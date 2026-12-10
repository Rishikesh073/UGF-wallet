import { getServerSupabase, getPublicRpcClient } from "../_lib/security.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const supabase = getServerSupabase();
  if (!supabase) {
    return res.status(503).json({ error: "Server Supabase credentials not configured" });
  }

  const { auctionId, txHash } = req.body || {};
  if (!auctionId || !txHash) {
    return res.status(400).json({ error: "auctionId and on-chain settlement txHash are required" });
  }

  try {
    // Verify the settlement transaction actually succeeded on-chain (no fake random txHash!)
    const client = getPublicRpcClient();
    const receipt = await client.getTransactionReceipt({ hash: txHash });
    if (!receipt || receipt.status !== "success") {
      return res.status(400).json({ error: "Settlement transaction not confirmed or reverted on-chain" });
    }

    const { data, error } = await supabase
      .from("auctions")
      .update({ settled: true, settlement_tx_hash: txHash })
      .eq("id", auctionId)
      .select()
      .single();

    if (error) throw error;

    const targets = [data.seller, data.current_bidder].filter(Boolean);
    if (targets.length > 0) {
      await supabase.from("notifications").insert(
        [...new Set(targets.map((w) => w.toLowerCase()))].map((recipient) => ({
          recipient_wallet: recipient,
          type: "SETTLED",
          auction_id: data.id,
          message: `Auction settled on-chain: ${data.nft_name} (${Number(data.current_bid).toFixed(2)} USDC).`,
        }))
      );
    }

    return res.status(200).json({ success: true, auction: data });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
