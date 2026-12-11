import { getServerSupabase, ensureUserProfile } from "../_lib/security.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const supabase = getServerSupabase();
  if (!supabase) {
    return res.status(503).json({ error: "Server Supabase credentials not configured" });
  }

  const {
    onchainAuctionId,
    seller,
    nftContract,
    tokenId,
    nftName,
    paymentToken,
    reservePriceRaw,
    reservePriceDisplay,
    minIncrementDisplay,
    endsAt,
    txHash,
  } = req.body || {};

  if (!seller || !nftContract || !tokenId || !paymentToken || !reservePriceRaw || !endsAt || !txHash) {
    return res.status(400).json({ error: "Missing required auction fields" });
  }

  try {
    const sellerLower = seller.toLowerCase();
    const normalizedName = String(nftName || `Badge #${tokenId}`).toLowerCase();
    const badgeType = normalizedName.includes("hacker")
      ? "hacker"
      : normalizedName.includes("builder")
      ? "builder"
      : normalizedName.includes("pioneer")
      ? "pioneer"
      : normalizedName.includes("legend")
      ? "legend"
      : "other";
    const sellerProfile = await ensureUserProfile(supabase, sellerLower);

    const record = {
      onchain_auction_id: String(onchainAuctionId || "0"),
      seller: sellerLower,
      nft_contract: nftContract.toLowerCase(),
      token_id: String(tokenId),
      nft_name: nftName || `Badge #${tokenId}`,
      badge_type: badgeType,
      payment_token: paymentToken.toLowerCase(),
      reserve_price_raw: String(reservePriceRaw),
      start_price: Number(reservePriceDisplay || 0),
      min_increment: Number(minIncrementDisplay || 0.01),
      current_bid: Number(reservePriceDisplay || 0),
      current_bidder: null,
      ends_at: endsAt,
      tx_hash: txHash,
      settled: false,
      created_at: new Date().toISOString(),
    };

    let { data, error } = await supabase.from("auctions").insert([record]).select().single();
    // Keep deployments compatible while the additive badge_type migration is
    // being applied to an existing Supabase project.
    if (error && String(error.message || "").toLowerCase().includes("badge_type")) {
      const legacyRecord = { ...record };
      delete legacyRecord.badge_type;
      ({ data, error } = await supabase.from("auctions").insert([legacyRecord]).select().single());
    }
    if (error) throw error;

    const sellerLabel = sellerProfile?.display_name || `${sellerLower.slice(0, 6)}…${sellerLower.slice(-4)}`;
    await supabase.from("notifications").insert([
      {
        recipient_wallet: null,
        type: "NEW_AUCTION",
        auction_id: data.id,
        message: `New auction live: ${data.nft_name} by ${sellerLabel} (Reserve ${data.start_price.toFixed(2)} USDC)`,
      },
    ]);

    return res.status(200).json({ success: true, auction: data });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
