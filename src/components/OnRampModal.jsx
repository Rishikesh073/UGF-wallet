import { useState } from "react";
import { IS_MAINNET } from "../config/networks.js";
import { TOKENS } from "../config/tokens.js";
import { isAddress, zeroAddress } from "viem";

export default function OnRampModal({ isOpen, onClose, address, onClaimFaucet }) {
  const [fiatAmount, setFiatAmount] = useState("50");
  const [asset, setAsset] = useState("USDC");
  const [provider, setProvider] = useState("coinbase");
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const handleLaunchOnRamp = async () => {
    if (!address) {
      setStatus({ type: "error", text: "Connect your wallet first." });
      return;
    }
    setLoading(true);
    setStatus(null);
    try {
      const res = await fetch("/api/onramp/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address, asset, fiatAmount, provider }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "On-ramp not configured");
      window.open(data.url, "_blank", "noopener,noreferrer");
      setStatus({ type: "success", text: "Opened regulated fiat on-ramp in a new tab." });
    } catch (err) {
      setStatus({ type: "error", text: err.message });
    } finally {
      setLoading(false);
    }
  };

  const handleStagingFaucet = async (token) => {
    setLoading(true);
    setStatus(null);
    try {
      await onClaimFaucet(token.address);
      setStatus({ type: "success", text: `Claimed staging ${token.symbol} directly to your wallet.` });
    } catch (err) {
      setStatus({ type: "error", text: err?.shortMessage || err?.message || "Faucet failed" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="glass rounded-2xl border border-slate-700 max-w-md w-full p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-white">
              {IS_MAINNET ? "Fund Wallet with Real Money" : "Fund Wallet (Staging & Fiat On-Ramp)"}
            </h3>
            <p className="text-xs text-slate-400">
              {IS_MAINNET
                ? "Buy real USDC or ETH on Base via regulated providers."
                : "Claim Base Sepolia staging tokens or test fiat on-ramp URLs."}
            </p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white text-sm cursor-pointer">
            ✕
          </button>
        </div>

        <div className="rounded-xl border border-slate-700/70 bg-slate-900/60 p-4 space-y-3">
          <p className="text-xs font-semibold text-blue-300 uppercase tracking-wider">Fiat On-Ramp (Card / Bank / UPI)</p>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">Amount (USD)</label>
              <input
                type="number"
                min="10"
                value={fiatAmount}
                onChange={(e) => setFiatAmount(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">Receive Asset</label>
              <select
                value={asset}
                onChange={(e) => setAsset(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
              >
                <option value="USDC">USDC (Base)</option>
                <option value="ETH">ETH (Base)</option>
              </select>
            </div>
          </div>
          <div className="flex gap-2">
            {["coinbase", "transak"].map((p) => (
              <button
                key={p}
                onClick={() => setProvider(p)}
                className={`flex-1 py-1.5 rounded-lg text-xs font-semibold capitalize border cursor-pointer ${
                  provider === p
                    ? "bg-blue-500/20 text-blue-300 border-blue-500/40"
                    : "bg-slate-900 text-slate-400 border-slate-700"
                }`}
              >
                {p}
              </button>
            ))}
          </div>
          <button
            onClick={handleLaunchOnRamp}
            disabled={loading}
            className="w-full py-2.5 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white cursor-pointer disabled:opacity-50"
          >
            {loading ? "Preparing session…" : `Continue to ${provider === "coinbase" ? "Coinbase Onramp" : "Transak"}`}
          </button>
        </div>

        {!IS_MAINNET && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-4 space-y-2">
            <p className="text-xs font-semibold text-emerald-300 uppercase tracking-wider">Base Sepolia Staging Faucets</p>
            <div className="grid grid-cols-2 gap-2">
              {TOKENS.filter((t) => t.hasFaucet && isAddress(t.address) && t.address !== zeroAddress).map((t) => (
                <button
                  key={t.symbol}
                  onClick={() => handleStagingFaucet(t)}
                  disabled={loading}
                  className="py-2 px-3 rounded-lg text-xs font-semibold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 cursor-pointer disabled:opacity-50"
                >
                  + Claim {t.symbol}
                </button>
              ))}
            </div>
          </div>
        )}

        {status && (
          <div
            className={`p-3 rounded-xl text-xs ${
              status.type === "error"
                ? "bg-red-950/40 text-red-300 border border-red-500/30"
                : "bg-emerald-950/40 text-emerald-300 border border-emerald-500/30"
            }`}
          >
            {status.text}
          </div>
        )}
      </div>
    </div>
  );
}
