/**
 * Builds a fiat on-ramp URL (Coinbase Onramp / Transak) for funding the user's connected EOA
 * with real USDC or ETH on Base without exposing API secrets to the client.
 */
export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { address, asset = "USDC", fiatAmount = "50", provider = "coinbase" } = req.body || {};
  if (!address || !address.startsWith("0x")) {
    return res.status(400).json({ error: "Valid 0x wallet address required" });
  }

  if (provider === "transak") {
    const apiKey = process.env.VITE_TRANSAK_API_KEY;
    if (!apiKey) {
      return res.status(503).json({ error: "Transak API key not configured" });
    }
    const params = new URLSearchParams({
      apiKey,
      environment: process.env.VITE_NETWORK_ENV === "mainnet" ? "PRODUCTION" : "STAGING",
      network: "base",
      cryptoCurrencyCode: asset,
      defaultFiatAmount: String(fiatAmount),
      walletAddress: address,
    });
    return res.status(200).json({ url: `https://global.transak.com/?${params.toString()}` });
  }

  const appId = process.env.VITE_COINBASE_ONRAMP_APP_ID;
  if (!appId) {
    return res.status(503).json({ error: "Coinbase Onramp App ID not configured" });
  }

  const addresses = JSON.stringify({ [address]: ["base"] });
  const assets = JSON.stringify([asset]);
  const params = new URLSearchParams({
    appId,
    addresses,
    assets,
    presetFiatAmount: String(fiatAmount),
    fiatCurrency: "USD",
  });

  return res.status(200).json({ url: `https://pay.coinbase.com/buy/select-asset?${params.toString()}` });
}
