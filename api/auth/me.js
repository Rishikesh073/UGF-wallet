import { getServerSupabase, getSessionWallet, ensureUserProfile } from "../_lib/security.js";

export default async function handler(req, res) {
  const wallet = getSessionWallet(req);
  if (!wallet) {
    return res.status(200).json({ authenticated: false, user: null });
  }

  const supabase = getServerSupabase();
  if (req.method === "PATCH") {
    const { displayName, preferences } = req.body || {};
    if (!supabase) {
      return res.status(200).json({
        authenticated: true,
        user: { wallet_address: wallet, display_name: displayName?.trim() || null, notification_preferences: preferences || null },
      });
    }
    const user = await ensureUserProfile(supabase, wallet, displayName, preferences);
    return res.status(200).json({ authenticated: true, user });
  }

  if (!supabase) {
    return res.status(200).json({ authenticated: true, user: { wallet_address: wallet } });
  }

  const { data } = await supabase.from("users").select("*").eq("wallet_address", wallet).single();
  return res.status(200).json({ authenticated: true, user: data || { wallet_address: wallet } });
}
