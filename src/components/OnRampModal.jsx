import { useState, useEffect, useRef } from "react";
import { IS_MAINNET } from "../config/networks.js";
import { TOKENS } from "../config/tokens.js";
import { isAddress, zeroAddress } from "viem";

export default function OnRampModal({ isOpen, onClose, wallet }) {
  const address = wallet?.address;
  const onClaimFaucet = wallet?.claimStagingFaucet;

  const dialogRef = useRef(null);
  const [fiatAmount, setFiatAmount] = useState("50");
  const [asset, setAsset] = useState("USDC");
  const [provider, setProvider] = useState("coinbase");
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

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
    if (!onClaimFaucet) return;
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
    <dialog
      ref={dialogRef}
      aria-labelledby="onramp-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <div className="space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 id="onramp-title" className="text-[26px] font-extrabold m-0 leading-tight">
              {IS_MAINNET ? "Add funds on Base" : "Fund Wallet (Public Faucets & On-Ramp)"}
            </h3>
            <p className="text-sm text-ink/75 m-0 mt-1">
              {IS_MAINNET
                ? "Buy USDC or ETH on Base via Coinbase Onramp or Transak."
                : "Get free Base Sepolia USDC & ETH from public faucets, or claim staging swap tokens."}
            </p>
          </div>
          <button type="button" onClick={onClose} className="ugf-btn ugf-btn-outline ugf-btn-sm">
            Close
          </button>
        </div>

        {!IS_MAINNET && (
          <div className="rounded-2xl bg-aqua p-4 space-y-3">
            <p className="text-sm font-extrabold m-0">Public Base Sepolia Faucets (USDC &amp; ETH)</p>
            <p className="text-xs text-ink/80 m-0">
              Badge minting uses official Base Sepolia USDC (<code>0x036C…CF7e</code>). Claim free testnet USDC &amp; ETH:
            </p>
            <div className="flex flex-wrap gap-2">
              <a
                href="https://faucet.circle.com/"
                target="_blank"
                rel="noreferrer"
                className="ugf-btn ugf-btn-dark ugf-btn-sm no-underline"
              >
                Circle USDC Faucet ↗
              </a>
              <a
                href="https://portal.cdp.coinbase.com/products/faucet"
                target="_blank"
                rel="noreferrer"
                className="ugf-btn ugf-btn-outline ugf-btn-sm no-underline"
              >
                Coinbase Base Sepolia Faucet ↗
              </a>
            </div>
          </div>
        )}

        {!IS_MAINNET && (
          <div className="rounded-2xl bg-lavender p-4 space-y-3">
            <p className="text-sm font-extrabold m-0">Staging Swap Token Faucets (1h cooldown)</p>
            <div className="grid grid-cols-3 gap-2">
              {TOKENS.filter((t) => t.hasFaucet && isAddress(t.address) && t.address !== zeroAddress).map((t) => (
                <button
                  key={t.symbol}
                  type="button"
                  onClick={() => handleStagingFaucet(t)}
                  disabled={loading || !address}
                  className="ugf-btn ugf-btn-dark ugf-btn-sm"
                >
                  + {t.symbol}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="rounded-2xl border-2 border-ink/15 p-4 space-y-3">
          <p className="text-sm font-extrabold m-0">Fiat On-Ramp (Card / Bank)</p>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs font-semibold block">
              Amount (USD)
              <input
                type="number"
                min="10"
                value={fiatAmount}
                onChange={(e) => setFiatAmount(e.target.value)}
                className="mt-1"
              />
            </label>
            <label className="text-xs font-semibold block">
              Receive Asset
              <select value={asset} onChange={(e) => setAsset(e.target.value)} className="mt-1">
                <option value="USDC">USDC (Base)</option>
                <option value="ETH">ETH (Base)</option>
              </select>
            </label>
          </div>

          <div className="flex gap-2">
            {["coinbase", "transak"].map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setProvider(p)}
                className={`flex-1 ugf-btn ugf-btn-sm capitalize ${
                  provider === p ? "ugf-btn-dark" : "ugf-btn-outline"
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleLaunchOnRamp}
            disabled={loading}
            className="ugf-btn w-full"
          >
            {loading ? "Preparing session…" : `Continue to ${provider === "coinbase" ? "Coinbase Onramp" : "Transak"}`}
          </button>
        </div>

        {status && (
          <div
            role="status"
            className={`rounded-2xl p-3 text-sm font-semibold ${
              status.type === "error" ? "bg-pink text-ink" : "bg-aqua text-ink"
            }`}
          >
            {status.text}
          </div>
        )}
      </div>
    </dialog>
  );
}
