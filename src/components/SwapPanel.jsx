import { useState, useEffect, useMemo } from "react";
import { EXPLORER_URL } from "../config/networks.js";
import { useTokenSwap, SWAP_STEP } from "../hooks/useTokenSwap.js";

export default function SwapPanel({ wallet, onStepChange, onLogsChange }) {
  const { isConnected, isCorrectChain, portfolio, prices, refetchAll, recordTx } = wallet;
  const tokens = portfolio.tokens;

  const [tokenInAddr, setTokenInAddr] = useState(tokens[0]?.address || "");
  const [tokenOutAddr, setTokenOutAddr] = useState(tokens[1]?.address || tokens[0]?.address || "");
  const [amountIn, setAmountIn] = useState("10");
  const [slippageBps, setSlippageBps] = useState(50); // 0.5%

  const tokenIn = useMemo(() => tokens.find((t) => t.address === tokenInAddr) || tokens[0], [tokens, tokenInAddr]);
  const tokenOut = useMemo(() => tokens.find((t) => t.address === tokenOutAddr) || tokens[1] || tokens[0], [tokens, tokenOutAddr]);

  const { step, logs, quote, txHash, isQuoting, isSwapping, error, fetchQuote, executeSwap } = useTokenSwap({
    prices,
    onSuccess: (hash) => {
      recordTx(`Swap ${tokenIn?.symbol} → ${tokenOut?.symbol}`, hash);
      refetchAll();
    },
  });

  useEffect(() => {
    if (onStepChange) onStepChange(step);
  }, [step, onStepChange]);

  useEffect(() => {
    if (onLogsChange) onLogsChange(logs);
  }, [logs, onLogsChange]);

  useEffect(() => {
    if (!tokenIn || !tokenOut || tokenIn.address === tokenOut.address) return;
    const t = setTimeout(() => {
      fetchQuote({ tokenIn, tokenOut, amountInStr: amountIn, slippageBps });
    }, 350);
    return () => clearTimeout(t);
  }, [tokenIn, tokenOut, amountIn, slippageBps, fetchQuote]);

  const handleFlip = () => {
    setTokenInAddr(tokenOutAddr);
    setTokenOutAddr(tokenInAddr);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-white">Real Token A → Token B Swap</h2>
          <p className="text-[11px] text-slate-400">
            Bidirectional on-chain AMM (Staging) &amp; 0x Aggregator (Mainnet) with slippage + deadline guards
          </p>
        </div>
        <div className="flex items-center gap-1">
          {[50, 100, 300].map((bps) => (
            <button
              key={bps}
              onClick={() => setSlippageBps(bps)}
              className={`px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer ${
                slippageBps === bps
                  ? "bg-blue-500/20 text-blue-300 border-blue-500/40"
                  : "bg-slate-900 text-slate-400 border-slate-700"
              }`}
            >
              {(bps / 100).toFixed(1)}%
            </button>
          ))}
        </div>
      </div>

      {/* Sell Token A */}
      <div className="rounded-xl bg-slate-900/70 border border-slate-700/70 p-4 space-y-2">
        <div className="flex justify-between text-[11px] text-slate-400">
          <span>From (Token A)</span>
          <span>
            Bal: {tokenIn ? tokenIn.balance.toFixed(4) : "0.00"} {tokenIn?.symbol}
          </span>
        </div>
        <div className="flex gap-2">
          <input
            type="number"
            min="0"
            step="any"
            value={amountIn}
            onChange={(e) => setAmountIn(e.target.value)}
            className="flex-1 bg-transparent text-xl font-bold text-white outline-none"
            placeholder="0.00"
          />
          <select
            value={tokenIn?.address || ""}
            onChange={(e) => setTokenInAddr(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs font-bold text-white"
          >
            {tokens.map((t) => (
              <option key={t.address} value={t.address}>
                {t.symbol}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Flip */}
      <div className="flex justify-center -my-2 relative z-10">
        <button
          onClick={handleFlip}
          className="px-3 py-1 rounded-full bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold text-blue-300 cursor-pointer"
        >
          ⇅ Flip A ↔ B
        </button>
      </div>

      {/* Buy Token B */}
      <div className="rounded-xl bg-slate-900/70 border border-slate-700/70 p-4 space-y-2">
        <div className="flex justify-between text-[11px] text-slate-400">
          <span>To (Token B)</span>
          <span>
            Bal: {tokenOut ? tokenOut.balance.toFixed(4) : "0.00"} {tokenOut?.symbol}
          </span>
        </div>
        <div className="flex gap-2 items-center">
          <div className="flex-1 text-xl font-bold text-emerald-300 font-mono">
            {isQuoting ? "Quoting…" : quote ? quote.amountOutFormatted.toFixed(6) : "0.00"}
          </div>
          <select
            value={tokenOut?.address || ""}
            onChange={(e) => setTokenOutAddr(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs font-bold text-white"
          >
            {tokens.map((t) => (
              <option key={t.address} value={t.address}>
                {t.symbol}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Route & Protection Info */}
      {quote && (
        <div className="rounded-xl bg-slate-900/50 border border-slate-800 p-3 text-xs space-y-1">
          <div className="flex justify-between text-slate-400">
            <span>Route</span>
            <span className="font-mono text-slate-200">{quote.routeSymbols.join(" → ")}</span>
          </div>
          <div className="flex justify-between text-slate-400">
            <span>Slippage Protection</span>
            <span className="text-emerald-400 font-mono">Max {(slippageBps / 100).toFixed(2)}% · 10m deadline</span>
          </div>
          {quote.priceImpactPct !== undefined && (
            <div className="flex justify-between text-slate-400">
              <span>Est. Price Impact</span>
              <span className={quote.priceImpactPct > 3 ? "text-amber-400" : "text-slate-200"}>
                {quote.priceImpactPct.toFixed(2)}%
              </span>
            </div>
          )}
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-red-950/40 border border-red-500/40 p-3 text-xs text-red-300">{error}</div>
      )}

      {step === SWAP_STEP.CONFIRMED && txHash && (
        <div className="rounded-xl bg-emerald-950/35 border border-emerald-500/40 p-3 flex items-center justify-between text-xs">
          <span className="text-emerald-300 font-bold">✓ Swap Settled On-Chain</span>
          <a href={`${EXPLORER_URL}/tx/${txHash}`} target="_blank" rel="noreferrer" className="text-blue-400 hover:underline font-mono">
            View Tx ↗
          </a>
        </div>
      )}

      <button
        onClick={() => executeSwap({ tokenIn, tokenOut, amountInStr: amountIn, slippageBps })}
        disabled={!isConnected || !isCorrectChain || isSwapping || !quote || tokenIn?.address === tokenOut?.address}
        className="w-full py-3 rounded-xl text-sm font-bold bg-blue-600 hover:bg-blue-500 text-white transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
      >
        {isSwapping ? "Simulating & Swapping…" : `Swap ${tokenIn?.symbol || "A"} → ${tokenOut?.symbol || "B"}`}
      </button>
    </div>
  );
}
