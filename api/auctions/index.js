import { getServerSupabase } from "../_lib/security.js";

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  const supabase = getServerSupabase();
  if (!supabase) return res.status(503).json({ error: "Server Supabase credentials not configured" });

  const { data, error } = await supabase
    .from("auctions")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) return res.status(500).json({ error: error.message });
  return res.status(200).json({ auctions: data || [] });
}
