import { getServerSupabase } from "../_lib/security.js";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const supabase = getServerSupabase();
  if (!supabase) {
    return res.status(503).json({ error: "Server Supabase credentials not configured" });
  }

  const { id } = req.query;
  try {
    if (id === "bids") {
      const wallet = String(req.query?.wallet || "").toLowerCase();
      const mode = String(req.query?.mode || "placed");
      const auctionId = String(req.query?.auctionId || "");
      const onchainAuctionId = String(req.query?.onchainAuctionId || "");

      if (mode === "all") {
        const { data, error } = await supabase.from("auctions").select("*").order("created_at", { ascending: false });
        if (error) return res.status(500).json({ error: error.message });
        return res.status(200).json({ auctions: data || [] });
      }

      if (auctionId || onchainAuctionId) {
        let resolvedId = auctionId;
        if (!resolvedId && onchainAuctionId) {
          const { data: row } = await supabase
            .from("auctions")
            .select("id")
            .eq("onchain_auction_id", onchainAuctionId.replace(/^onchain-/, ""))
            .maybeSingle();
          resolvedId = row?.id || "";
        }
        if (!resolvedId) return res.status(200).json({ bids: [] });
        const { data, error } = await supabase.from("bids").select("*").eq("auction_id", resolvedId).order("amount", { ascending: false });
        if (error) return res.status(500).json({ error: error.message });
        return res.status(200).json({ bids: data || [] });
      }

      if (!wallet) return res.status(400).json({ error: "wallet is required" });
      if (mode === "received") {
        const { data: sellerAuctions, error: sellerError } = await supabase
          .from("auctions")
          .select("id, onchain_auction_id")
          .eq("seller", wallet);
        if (sellerError) return res.status(500).json({ error: sellerError.message });
        const ids = (sellerAuctions || []).map((row) => row.id);
        if (!ids.length) return res.status(200).json({ auctionIds: [], onchainAuctionIds: [] });
        const { data: rows, error } = await supabase.from("bids").select("auction_id").in("auction_id", ids);
        if (error) return res.status(500).json({ error: error.message });
        const bidIds = new Set((rows || []).map((row) => String(row.auction_id)));
        return res.status(200).json({
          auctionIds: [...bidIds],
          onchainAuctionIds: (sellerAuctions || []).filter((row) => bidIds.has(String(row.id))).map((row) => String(row.onchain_auction_id)),
        });
      }

      const { data: rows, error } = await supabase.from("bids").select("auction_id").eq("bidder", wallet);
      if (error) return res.status(500).json({ error: error.message });
      const ids = [...new Set((rows || []).map((row) => String(row.auction_id)))];
      const { data: bidderAuctions } = ids.length
        ? await supabase.from("auctions").select("id, onchain_auction_id").in("id", ids)
        : { data: [] };
      return res.status(200).json({
        auctionIds: ids,
        onchainAuctionIds: (bidderAuctions || []).map((row) => String(row.onchain_auction_id)),
      });
    }

    const [{ data: auction, error: aErr }, { data: bids }] = await Promise.all([
      supabase.from("auctions").select("*").eq("id", id).single(),
      supabase.from("bids").select("*").eq("auction_id", id).order("amount", { ascending: false }),
    ]);

    if (aErr || !auction) return res.status(404).json({ error: "Auction not found" });
    return res.status(200).json({ auction, bids: bids || [] });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
