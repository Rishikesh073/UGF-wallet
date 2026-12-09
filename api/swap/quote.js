import { getActiveChain } from "../_lib/security.js";

/**
 * Server-side DEX aggregator quote proxy (0x Swap API on Base Mainnet).
 * Keeps ZEROX_API_KEY strictly on the server.
 */
export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { sellToken, buyToken, sellAmount, taker, slippageBps = "50" } = req.query;
  if (!sellToken || !buyToken || !sellAmount) {
    return res.status(400).json({ error: "sellToken, buyToken, and sellAmount are required" });
  }

  const { chainId } = getActiveChain();
  if (chainId !== 8453) {
    return res.status(400).json({
      error: "0x mainnet aggregator proxy is only active in mainnet mode; Base Sepolia uses TokenSwapRouter directly on-chain.",
    });
  }

  const apiKey = process.env.ZEROX_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ error: "ZEROX_API_KEY not configured on server" });
  }

  try {
    const params = new URLSearchParams({
      chainId: "8453",
      sellToken: String(sellToken),
      buyToken: String(buyToken),
      sellAmount: String(sellAmount),
      slippageBps: String(slippageBps),
    });
    if (taker) params.set("taker", String(taker));

    const response = await fetch(`https://api.0x.org/swap/allowance-holder/quote?${params.toString()}`, {
      headers: {
        "0x-api-key": apiKey,
        "0x-version": "v2",
      },
    });
    const data = await response.json();
    return res.status(response.status).json(data);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
