import { getServerSupabase, getSessionWallet, ensureUserProfile } from "../_lib/security.js";

export default async function handler(req, res) {
  const supabase = getServerSupabase();
  if (!supabase) {
    return res.status(200).json({ notifications: [], unreadCount: 0 });
  }

  const sessionWallet = getSessionWallet(req);
  const queryWallet = String(req.query?.wallet || req.body?.wallet || "").toLowerCase();
  if (sessionWallet && queryWallet && sessionWallet !== queryWallet) {
    return res.status(403).json({ error: "Notification wallet does not match the active session" });
  }
  const wallet = sessionWallet || (queryWallet.startsWith("0x") ? queryWallet : null);

  if (req.method === "POST") {
    if (!wallet) {
      return res.status(401).json({ error: "Connect wallet or sign in first" });
    }
    await ensureUserProfile(supabase, wallet);
    await supabase
      .from("users")
      .update({ last_notifications_read_at: new Date().toISOString() })
      .eq("wallet_address", wallet);

    return res.status(200).json({ success: true });
  }

  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  let query = supabase
    .from("notifications")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(25);

  if (wallet) {
    query = query.or(`recipient_wallet.is.null,recipient_wallet.eq.${wallet}`);
  } else {
    query = query.is("recipient_wallet", null);
  }

  const { data: notifications, error } = await query;
  if (error) {
    return res.status(500).json({ error: error.message });
  }

  let lastReadAt = 0;
  if (wallet) {
    const { data: userRow } = await supabase
      .from("users")
      .select("last_notifications_read_at")
      .eq("wallet_address", wallet)
      .single();
    if (userRow?.last_notifications_read_at) {
      lastReadAt = new Date(userRow.last_notifications_read_at).getTime();
    }
  }

  const enriched = (notifications || []).map((n) => ({
    ...n,
    is_unread: new Date(n.created_at).getTime() > lastReadAt,
  }));

  return res.status(200).json({
    notifications: enriched,
    unreadCount: enriched.filter((n) => n.is_unread).length,
  });
}
