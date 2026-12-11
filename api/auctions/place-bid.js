import {
  getServerSupabase,
  getActiveChain,
  verifyAuctionBidSignature,
  checkBidderSolvency,
  ensureUserProfile,
} from "../_lib/security.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const supabase = getServerSupabase();
  if (!supabase) {
    return res.status(503).json({ error: "Server Supabase credentials not configured" });
  }

  const { auctionId, bid, signature, amountDisplay } = req.body || {};
  const escrowAddress = process.env.VITE_AUCTION_ESCROW_ADDRESS;

  if (!auctionId || !bid || !signature || !escrowAddress) {
    return res.status(400).json({ error: "Missing bid payload, signature, or escrow configuration" });
  }

  try {
    let { data: auction, error: fetchErr } = await supabase
      .from("auctions")
      .select("*")
      .eq("id", auctionId)
      .single();

    // The client may be displaying an on-chain fallback row (for example
    // "onchain-4") when the indexed UUID is not available in the browser.
    // Resolve that public on-chain auction number to the real Supabase row
    // before inserting the bid.
    if ((!auction || fetchErr) && String(auctionId).startsWith("onchain-")) {
      const onchainId = String(auctionId).slice("onchain-".length);
      const fallback = await supabase
        .from("auctions")
        .select("*")
        .eq("onchain_auction_id", onchainId)
        .single();
      auction = fallback.data;
      fetchErr = fallback.error;
    }

    if (fetchErr || !auction) return res.status(404).json({ error: "Auction not found" });
    if (auction.settled) return res.status(400).json({ error: "Auction already settled" });
    if (new Date(auction.ends_at) <= new Date()) return res.status(400).json({ error: "Auction ended" });

    // Strict EIP-712 verification (no silent catch!)
    const { chainId } = getActiveChain();
    const isSigValid = await verifyAuctionBidSignature({
      verifyingContract: escrowAddress,
      chainId,
      bid,
      signature,
    });
    if (!isSigValid) {
      return res.status(401).json({ error: "Invalid EIP-712 bid signature" });
    }

    if (BigInt(bid.deadline) <= BigInt(Math.floor(Date.now() / 1000))) {
      return res.status(400).json({ error: "Bid signature deadline has already expired" });
    }

    // Verify bid exceeds current high + min increment
    const numericDisplay = Number(amountDisplay);
    const currentHigh = Number(auction.current_bid || auction.start_price || 0);
    const minInc = Number(auction.min_increment || 0.01);
    if (!Number.isFinite(numericDisplay) || numericDisplay < currentHigh + minInc) {
      return res.status(400).json({ error: `Bid must be at least ${(currentHigh + minInc).toFixed(2)}` });
    }

    // On-chain solvency verification (balance + escrow allowance)
    const solvency = await checkBidderSolvency({
      bidder: bid.bidder,
      paymentToken: bid.paymentToken,
      escrowAddress,
      requiredAmount: bid.amount,
    });
    if (!solvency.hasBalance || !solvency.hasAllowance) {
      return res.status(400).json({
        error: !solvency.hasBalance
          ? "Insufficient on-chain token balance for this bid"
          : "Insufficient AuctionEscrow allowance — approve payment token first",
      });
    }

    // Anti-sniping 2m extension
    const timeRemaining = new Date(auction.ends_at).getTime() - Date.now();
    const updatedEndsAt =
      timeRemaining < 120_000 ? new Date(Date.now() + 120_000).toISOString() : auction.ends_at;

    const bidderLower = bid.bidder.toLowerCase();
    await ensureUserProfile(supabase, bidderLower);

    const { data: bidRecord, error: bidErr } = await supabase
      .from("bids")
      .insert({
        auction_id: auction.id,
        bidder: bidderLower,
        amount: numericDisplay,
        amount_raw: String(bid.amount),
        nonce: String(bid.nonce),
        deadline: String(bid.deadline),
        signature,
      })
      .select()
      .single();

    if (bidErr) throw bidErr;

    const prevBidder = auction.current_bidder?.toLowerCase();

    const { error: auctionUpdateError } = await supabase
      .from("auctions")
      .update({
        current_bid: numericDisplay,
        current_bidder: bidderLower,
        winning_bid_payload: { bid, signature },
        ends_at: updatedEndsAt,
      })
      .eq("id", auction.id);
    if (auctionUpdateError) throw auctionUpdateError;

    const notifications = [
      {
        // A new-bid alert is private to the auction owner.
        recipient_wallet: auction.seller.toLowerCase(),
        type: "NEW_AUCTION",
        auction_id: auction.id,
        message: `New bid received on ${auction.nft_name}: ${numericDisplay.toFixed(2)} USDC.`,
      },
    ];
    if (prevBidder && prevBidder !== bidderLower) {
      notifications.push({
        recipient_wallet: prevBidder,
        type: "OUTBID",
        auction_id: auction.id,
        message: `You were outbid on ${auction.nft_name}! New top bid: ${numericDisplay.toFixed(2)} USDC.`,
      });
    }
    await supabase.from("notifications").insert(notifications);

    return res.status(200).json({ success: true, bid: bidRecord, endsAt: updatedEndsAt });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
