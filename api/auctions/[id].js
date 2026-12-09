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
