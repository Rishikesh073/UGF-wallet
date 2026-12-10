import { useState } from "react";
import { ACTIVE_CHAIN, EXPLORER_URL, IS_MAINNET } from "../config/networks.js";

export default function WalletDashboard({ wallet, onOpenOnRamp, onNavigate }) {
  const {
    address,
    isConnected,
    isCorrectChain,
    switchToActiveChain,
    isSwitching,
    portfolio,
    activeAllowances,
    txHistory,
    lastPriceSync,
    revokeAllowance,
    refetchAll,
  } = wallet;

  const [revokingKey, setRevokingKey] = useState(null);
  const [msg, setMsg] = useState(null);

  const handleRevoke = async (tokenAddr, spenderAddr, key) => {
    setRevokingKey(key);
    setMsg(null);
    try {
      await revokeAllowance(tokenAddr, spenderAddr);
      setMsg({ type: "success", text: "Allowance revoked (set to 0)." });
    } catch (err) {
      setMsg({ type: "error", text: err?.shortMessage || err?.message || "Revoke failed" });
    } finally {
      setRevokingKey(null);
    }
  };

  if (!isConnected) {
    return (
      <section className="space-y-6">
        <h2 className="rise text-[clamp(34px,5vw,56px)] font-extrabold leading-none tracking-[-0.02em] m-0">
          Wallet
          <small className="block text-lg font-normal tracking-normal mt-2.5 text-ink/75">
            Connect your wallet to view balances, faucets, and token approvals.
          </small>
        </h2>
        <div className="ugf-panel rise text-center py-12 space-y-3">
          <h3 className="text-[28px] font-extrabold m-0">Wallet not connected</h3>
          <p className="text-base text-ink/75 max-w-md mx-auto">
            Use a wallet button in the header to connect on {ACTIVE_CHAIN.name}.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-7">
      <div className="rise flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-[clamp(34px,5vw,56px)] font-extrabold leading-none tracking-[-0.02em] m-0">
            Wallet
            <small className="block text-lg font-normal tracking-normal mt-2.5 text-ink/75">
              {IS_MAINNET ? "Base Mainnet" : "Base Sepolia"} ·{" "}
              <span className="font-mono text-sm">{address}</span>
              {lastPriceSync ? ` · Synced ${lastPriceSync.toLocaleTimeString()}` : ""}
            </small>
          </h2>
        </div>

        {!isCorrectChain && (
          <button
            type="button"
            onClick={switchToActiveChain}
            disabled={isSwitching}
            className="ugf-btn ugf-btn-sm"
          >
            {isSwitching ? "Switching…" : `Switch to ${ACTIVE_CHAIN.name}`}
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-7 items-start">
        {/* Portfolio Overview */}
        <div className="ugf-panel rise flex-1 basis-[380px] space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <span className="text-sm font-semibold text-ink/70">
                {IS_MAINNET ? "Total balance" : "Total balance (Testnet Est.)"}
              </span>
              <div className="text-[clamp(48px,7vw,84px)] font-extrabold leading-none mt-1">
                ${portfolio.totalUsd.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={onOpenOnRamp} className="ugf-btn ugf-btn-sm">
                Add funds
              </button>
              <button type="button" onClick={refetchAll} className="ugf-btn ugf-btn-outline ugf-btn-sm">
                Refresh
              </button>
            </div>
          </div>

          <svg viewBox="0 0 700 110" className="w-full" role="img" aria-label="Portfolio accent line">
            <path
              d="M0 72H180L200 54L220 72H270L295 14L325 100L350 48L370 72H500L520 50L540 72H700"
              fill="none"
              stroke="#ff4d9d"
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>

          <div>
            <div className="ugf-row">
              <div>
                <b className="block">ETH</b>
                <span className="text-sm text-ink/65">Native Gas Token</span>
              </div>
              <div className="text-right">
                <b className="block font-mono">{portfolio.ethFormatted.toFixed(5)} ETH</b>
                <span className="text-sm text-ink/65">${portfolio.ethUsd.toFixed(2)}</span>
              </div>
            </div>

            {portfolio.tokens.map((t) => (
              <div key={t.address} className="ugf-row">
                <div>
                  <b className="block">{t.symbol}</b>
                  <span className="text-sm text-ink/65">
                    {t.name} · ${t.priceUsd.toLocaleString()}
                  </span>
                </div>
                <div className="text-right">
                  <b className="block font-mono">
                    {t.balance.toFixed(t.decimals <= 8 ? 4 : 5)} {t.symbol}
                  </b>
                  <span className="text-sm text-ink/65">${t.valueUsd.toFixed(2)}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-2 pt-2">
            <button type="button" onClick={() => onNavigate("mint")} className="ugf-btn ugf-btn-dark ugf-btn-sm">
              Mint badge
            </button>
            <button type="button" onClick={() => onNavigate("swap")} className="ugf-btn ugf-btn-outline ugf-btn-sm">
              Swap tokens
            </button>
            <button type="button" onClick={() => onNavigate("auctions")} className="ugf-btn ugf-btn-outline ugf-btn-sm">
              Escrow auctions
            </button>
          </div>
        </div>

        {/* Token Approvals & Activity */}
        <div className="flex-1 basis-[340px] space-y-7">
          <div className="ugf-panel rise space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[24px] font-extrabold m-0">Token approvals</h3>
              <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-lavender text-ink">
                {activeAllowances.length} Active
              </span>
            </div>
            <p className="text-sm text-ink/70 m-0">
              Review and revoke ERC-20 spending permissions granted to the badge, swap, or escrow contracts.
            </p>

            {msg && (
              <div
                role="status"
                className={`rounded-2xl p-3 text-sm font-semibold ${
                  msg.type === "error" ? "bg-pink text-ink" : "bg-aqua text-ink"
                }`}
              >
                {msg.text}
              </div>
            )}

            {activeAllowances.length === 0 ? (
              <p className="text-sm text-ink/65 bg-surface-input rounded-2xl p-4 m-0">
                No active ERC-20 allowances detected for BadgeNFT v2, TokenSwapRouter, or AuctionEscrow.
              </p>
            ) : (
              <div>
                {activeAllowances.map((item) => {
                  const key = `${item.token.address}-${item.spender.address}`;
                  return (
                    <div key={key} className="ugf-row">
                      <div>
                        <b className="block text-base">
                          {item.spender.label}, {Number(item.allowanceFormatted).toFixed(2)} {item.token.symbol}
                        </b>
                        <span className="text-xs font-mono text-ink/60">
                          {item.spender.address.slice(0, 8)}…{item.spender.address.slice(-6)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRevoke(item.token.address, item.spender.address, key)}
                        disabled={revokingKey === key || !isCorrectChain}
                        className="ugf-btn ugf-btn-dark ugf-btn-sm"
                      >
                        {revokingKey === key ? "Revoking…" : "Revoke"}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="ugf-panel rise space-y-3">
            <h3 className="text-[24px] font-extrabold m-0">Session activity</h3>
            {txHistory.length === 0 ? (
              <p className="text-sm text-ink/65 m-0">
                Transactions confirmed in this session will appear here.
              </p>
            ) : (
              <div>
                {txHistory.map((tx, i) => (
                  <div key={`${tx.hash}-${i}`} className="ugf-row">
                    <div>
                      <b className="block text-base">{tx.label}</b>
                      <span className="text-xs text-ink/60">{tx.time}</span>
                    </div>
                    <a
                      href={`${EXPLORER_URL}/tx/${tx.hash}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sm font-mono font-bold underline"
                    >
                      {tx.hash.slice(0, 8)}… ↗
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
