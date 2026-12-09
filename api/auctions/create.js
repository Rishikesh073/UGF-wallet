import { getServerSupabase } from "../_lib/security.js";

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
    const record = {
      onchain_auction_id: String(onchainAuctionId || "0"),
      seller: seller.toLowerCase(),
      nft_contract: nftContract.toLowerCase(),
      token_id: String(tokenId),
      nft_name: nftName || `Badge #${tokenId}`,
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

    const { data, error } = await supabase.from("auctions").insert([record]).select().single();
    if (error) throw error;

    return res.status(200).json({ success: true, auction: data });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
