import { verifyMessage } from "viem";
import {
  getServerSupabase,
  verifyAuthToken,
  setSessionCookie,
  ensureUserProfile,
} from "../_lib/security.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { wallet, signature, nonceToken, displayName } = req.body || {};
  if (!wallet || !signature || !nonceToken) {
    return res.status(400).json({ error: "wallet, signature, and nonceToken are required" });
  }

  const parsed = verifyAuthToken(nonceToken);
  if (!parsed || parsed.wallet !== wallet.toLowerCase()) {
    return res.status(401).json({ error: "Expired or invalid login nonce" });
  }

  const message = `Sign in to UGF Wallet\n\nWallet: ${parsed.wallet}\nNonce: ${parsed.nonce}`;
  const valid = await verifyMessage({
    address: wallet,
    message,
    signature,
  });

  if (!valid) {
    return res.status(401).json({ error: "Invalid wallet signature" });
  }

  const supabase = getServerSupabase();
  const user = supabase
    ? await ensureUserProfile(supabase, parsed.wallet, displayName)
    : { wallet_address: parsed.wallet, display_name: displayName?.trim() || null };

  setSessionCookie(res, parsed.wallet);
  return res.status(200).json({ success: true, user });
}
