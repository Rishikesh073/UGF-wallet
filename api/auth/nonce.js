import crypto from "node:crypto";
import { signAuthPayload } from "../_lib/security.js";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const wallet = String(req.query?.wallet || "").toLowerCase();
  if (!wallet.startsWith("0x") || wallet.length !== 42) {
    return res.status(400).json({ error: "Valid wallet query param required" });
  }

  const nonce = crypto.randomBytes(12).toString("hex");
  const nonceToken = signAuthPayload({ wallet, nonce }, 300); // 5m expiry
  const message = `Sign in to UGF Wallet\n\nWallet: ${wallet}\nNonce: ${nonce}`;

  return res.status(200).json({ nonce, nonceToken, message });
}
