import { getServerSupabase } from "../_lib/security.js";

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  const supabase = getServerSupabase();
  if (!supabase) return res.status(503).json({ error: "Server Supabase credentials not configured" });

  const wallet = String(req.query?.wallet || "").toLowerCase();
  const mode = String(req.query?.mode || "placed");
  const auctionId = String(req.query?.auctionId || "");
  const onchainAuctionId = String(req.query?.onchainAuctionId || "");

  if (auctionId || onchainAuctionId) {
    let resolvedId = auctionId;
    if (!resolvedId && onchainAuctionId) {
      const { data: auction } = await supabase
        .from("auctions")
        .select("id")
        .eq("onchain_auction_id", onchainAuctionId.replace(/^onchain-/, ""))
        .maybeSingle();
      resolvedId = auction?.id || "";
    }
    if (!resolvedId) return res.status(200).json({ bids: [] });
    const { data, error } = await supabase
      .from("bids")
      .select("*")
      .eq("auction_id", resolvedId)
      .order("amount", { ascending: false });
    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json({ bids: data || [] });
  }

  if (!wallet) return res.status(400).json({ error: "wallet is required" });
  if (mode === "received") {
    const { data: auctions, error: auctionError } = await supabase
      .from("auctions")
      .select("id, onchain_auction_id")
      .eq("seller", wallet);
    if (auctionError) return res.status(500).json({ error: auctionError.message });
    const ids = (auctions || []).map((a) => a.id);
    if (!ids.length) return res.status(200).json({ auctionIds: [], onchainAuctionIds: [] });
    const { data: bids, error } = await supabase.from("bids").select("auction_id").in("auction_id", ids);
    if (error) return res.status(500).json({ error: error.message });
    const bidIds = new Set((bids || []).map((b) => String(b.auction_id)));
    return res.status(200).json({
      auctionIds: [...bidIds],
      onchainAuctionIds: (auctions || []).filter((a) => bidIds.has(String(a.id))).map((a) => String(a.onchain_auction_id)),
    });
  }

  const { data, error } = await supabase.from("bids").select("auction_id").eq("bidder", wallet);
  if (error) return res.status(500).json({ error: error.message });
  const ids = [...new Set((data || []).map((b) => String(b.auction_id)))];
  const { data: auctions } = ids.length
    ? await supabase.from("auctions").select("id, onchain_auction_id").in("id", ids)
    : { data: [] };
  return res.status(200).json({
    auctionIds: ids,
    onchainAuctionIds: (auctions || []).map((a) => String(a.onchain_auction_id)),
  });
}
