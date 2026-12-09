import { useState } from "react";
import { EXPLORER_URL, IS_MAINNET } from "../config/networks.js";

export default function WalletDashboard({
  wallet,
  onOpenOnRamp,
  onNavigate,
}) {
  const {
    address,
    isConnected,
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
      <div className="glass rounded-2xl border border-slate-800 p-10 text-center space-y-3">
        <h2 className="text-lg font-bold text-white">Connect Your Wallet to Access Real-Time Portfolio</h2>
        <p className="text-xs text-slate-400 max-w-md mx-auto">
          Connect MetaMask, Coinbase Wallet, or WalletConnect using the header buttons to view live balances,
          fund via fiat on-ramp, manage token approvals, and execute gasless or native transactions.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Portfolio Overview */}
      <div className="lg:col-span-7 glass rounded-2xl border border-slate-800 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-slate-400">
              Total Portfolio Value ({IS_MAINNET ? "Base Mainnet" : "Base Sepolia Staging"})
            </p>
            <h2 className="text-3xl font-bold text-white mt-0.5">
              ${portfolio.totalUsd.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </h2>
            <p className="text-[11px] text-slate-500 font-mono mt-1">
              EOA: {address} {lastPriceSync ? `· Synced ${lastPriceSync.toLocaleTimeString()}` : ""}
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={onOpenOnRamp}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer"
            >
              + Deposit / Fund
            </button>
            <button
              onClick={refetchAll}
              className="px-3 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer"
            >
              Refresh
            </button>
          </div>
        </div>

        {/* Asset Rows */}
        <div className="space-y-2">
          <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-3 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-slate-600 to-slate-400 flex items-center justify-center text-xs font-bold text-white">
                ETH
              </div>
              <div>
                <p className="text-xs font-bold text-white">Native Ether (Gas)</p>
                <p className="text-[11px] text-slate-400">Base Gas Token</p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-xs font-mono font-bold text-white">{portfolio.ethFormatted.toFixed(5)} ETH</p>
              <p className="text-[11px] text-slate-400">${portfolio.ethUsd.toFixed(2)}</p>
            </div>
          </div>

          {portfolio.tokens.map((t) => (
            <div
              key={t.address}
              className="rounded-xl bg-slate-900/70 border border-slate-800 p-3 flex items-center justify-between"
            >
              <div className="flex items-center gap-3">
                <div
                  className={`w-8 h-8 rounded-full bg-gradient-to-br ${t.color} flex items-center justify-center text-[11px] font-bold text-white`}
                >
                  {t.symbol.slice(0, 4)}
                </div>
                <div>
                  <p className="text-xs font-bold text-white">{t.name}</p>
                  <p className="text-[11px] text-slate-400">${t.priceUsd.toLocaleString()}</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-xs font-mono font-bold text-white">
                  {t.balance.toFixed(t.decimals <= 8 ? 4 : 5)} {t.symbol}
                </p>
                <p className="text-[11px] text-slate-400">${t.valueUsd.toFixed(2)}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Quick Actions */}
        <div className="grid grid-cols-3 gap-2 pt-2">
          <button
            onClick={() => onNavigate("swap")}
            className="py-2 rounded-xl text-xs font-bold bg-blue-500/15 hover:bg-blue-500/25 text-blue-300 border border-blue-500/30 cursor-pointer"
          >
            Swap A → B
          </button>
          <button
            onClick={() => onNavigate("mint")}
            className="py-2 rounded-xl text-xs font-bold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 cursor-pointer"
          >
            Mint NFT
          </button>
          <button
            onClick={() => onNavigate("auction")}
            className="py-2 rounded-xl text-xs font-bold bg-purple-500/15 hover:bg-purple-500/25 text-purple-300 border border-purple-500/30 cursor-pointer"
          >
            Auctions
          </button>
        </div>
      </div>

      {/* Security Shield & Live Tx History */}
      <div className="lg:col-span-5 space-y-4">
        <div className="glass rounded-2xl border border-amber-500/25 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-amber-300">Security Shield — Active Token Allowances</h3>
            <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 font-semibold">
              {activeAllowances.length} Active
            </span>
          </div>
          <p className="text-[11px] text-slate-400">
            Review and revoke ERC-20 spending permissions granted to routers or escrow contracts.
          </p>

          {msg && (
            <div className={`p-2 rounded-lg text-xs ${msg.type === "error" ? "bg-red-950/50 text-red-300" : "bg-emerald-950/50 text-emerald-300"}`}>
              {msg.text}
            </div>
          )}

          {activeAllowances.length === 0 ? (
            <div className="rounded-xl bg-slate-900/60 border border-slate-800 p-4 text-xs text-slate-400">
              No exposed ERC-20 allowances detected. Your wallet permissions are minimal.
            </div>
          ) : (
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {activeAllowances.map((item) => {
                const key = `${item.token.address}-${item.spender.address}`;
                return (
                  <div key={key} className="rounded-xl bg-slate-900/70 border border-slate-800 p-3 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold text-white">
                        {item.token.symbol} → {item.spender.label}
                      </p>
                      <p className="text-[11px] text-slate-400 font-mono">
                        Allowed: {Number(item.allowanceFormatted).toFixed(4)} {item.token.symbol}
                      </p>
                    </div>
                    <button
                      onClick={() => handleRevoke(item.token.address, item.spender.address, key)}
                      disabled={revokingKey === key}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-red-500/20 hover:bg-red-500/30 text-red-300 border border-red-500/30 cursor-pointer disabled:opacity-50"
                    >
                      {revokingKey === key ? "Revoking…" : "Revoke"}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="glass rounded-2xl border border-slate-800 p-5 space-y-3">
          <h3 className="text-sm font-bold text-white">Real-Time Activity</h3>
          {txHistory.length === 0 ? (
            <p className="text-xs text-slate-500">Transactions confirmed in this session will appear here.</p>
          ) : (
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {txHistory.map((tx, i) => (
                <div key={`${tx.hash}-${i}`} className="rounded-lg bg-slate-900/60 border border-slate-800 px-3 py-2 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-semibold text-slate-200">{tx.label}</p>
                    <p className="text-[10px] text-slate-500">{tx.time}</p>
                  </div>
                  <a
                    href={`${EXPLORER_URL}/tx/${tx.hash}`}
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono text-[11px] text-emerald-400 hover:underline"
                  >
                    {tx.hash.slice(0, 8)}…↗
                  </a>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
