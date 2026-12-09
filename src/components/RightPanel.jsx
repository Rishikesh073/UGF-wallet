import { useState, useEffect } from "react";
import { NFT_CATALOG, DEFAULT_NFT } from "../config/nftCatalog.js";
import { EXPLORER_URL } from "../config/networks.js";
import { PAYMENT_TOKEN } from "../config/tokens.js";
import { useUGFMint, MINT_STEP } from "../hooks/useUGFMint.js";

export default function RightPanel({ wallet, onStepChange, onLogsChange, onOpenOnRamp, onNavigate }) {
  const [selectedTier, setSelectedTier] = useState(DEFAULT_NFT);
  const { isConnected, isCorrectChain, paymentBalance, refetchAll, recordTx } = wallet;

  const { step, logs, txHash, tokenId, isLoading, error, mint, reset } = useUGFMint({
    onSuccess: (hash) => {
      recordTx(`Minted ${selectedTier.name}`, hash);
      refetchAll();
    },
  });

  useEffect(() => {
    if (onStepChange) onStepChange(step);
  }, [step, onStepChange]);

  useEffect(() => {
    if (onLogsChange) onLogsChange(logs);
  }, [logs, onLogsChange]);

  return (
    <div className="flex flex-col h-full space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-white">With UGF Wallet v2</h2>
          <p className="text-[11px] text-emerald-400">Simulated · Exact-Approval · ERC-2981 NFT</p>
        </div>
        <div className="text-right">
          <p className="text-xs font-mono font-bold text-emerald-300">
            {paymentBalance.toFixed(2)} {PAYMENT_TOKEN.symbol}
          </p>
          <button onClick={onOpenOnRamp} className="text-[10px] text-blue-400 hover:underline cursor-pointer">
            + Fund Wallet
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {NFT_CATALOG.map((tier) => {
          const active = selectedTier.id === tier.id;
          return (
            <button
              key={tier.id}
              onClick={() => setSelectedTier(tier)}
              className={`text-left rounded-xl p-3 border bg-gradient-to-br ${tier.bgGradient} transition cursor-pointer ${
                active ? "border-emerald-400 ring-1 ring-emerald-400/50" : tier.borderColor
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${tier.badgeColor}`}>{tier.rarity}</span>
                <span className="text-xs font-mono font-bold text-white">{tier.priceDisplay}</span>
              </div>
              <p className="text-xs font-bold text-white">{tier.name}</p>
              <p className="text-[10px] text-slate-400 mt-0.5">Cap: {tier.maxSupply}</p>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="rounded-xl bg-red-950/40 border border-red-500/40 p-3 text-xs text-red-300">{error}</div>
      )}

      {step === MINT_STEP.CONFIRMED && txHash ? (
        <div className="rounded-xl bg-emerald-950/35 border border-emerald-500/40 p-4 space-y-2 mt-auto">
          <p className="text-xs font-bold text-emerald-300">
            ✓ Minted {selectedTier.name} {tokenId ? `#${tokenId}` : ""}
          </p>
          <div className="flex items-center justify-between text-xs">
            <a href={`${EXPLORER_URL}/tx/${txHash}`} target="_blank" rel="noreferrer" className="text-blue-400 hover:underline font-mono">
              View Tx ↗
            </a>
            <div className="flex gap-2">
              <button onClick={() => onNavigate("my-nfts")} className="text-emerald-300 font-bold hover:underline cursor-pointer">
                Sell in Auction →
              </button>
              <button onClick={reset} className="text-slate-400 hover:text-white cursor-pointer">
                Mint Another
              </button>
            </div>
          </div>
        </div>
      ) : (
        <button
          onClick={() => mint(selectedTier)}
          disabled={!isConnected || !isCorrectChain || isLoading}
          className="mt-auto w-full py-3 rounded-xl text-sm font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {isLoading ? "Simulating & Minting…" : `Mint ${selectedTier.name} (${selectedTier.priceDisplay})`}
        </button>
      )}
    </div>
  );
}
