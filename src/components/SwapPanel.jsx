import { useState, useEffect, useMemo } from "react";
import { formatUnits } from "viem";
import { ACTIVE_CHAIN, EXPLORER_URL, IS_MAINNET } from "../config/networks.js";
import { useTokenSwap, SWAP_STEP } from "../hooks/useTokenSwap.js";

export default function SwapPanel({ wallet, onStepChange, onLogsChange }) {
  const {
    isConnected,
    isCorrectChain,
    switchToActiveChain,
    isSwitching,
    portfolio,
    prices,
    refetchAll,
    recordTx,
  } = wallet;
  const tokens = portfolio.tokens;

  const [tokenInAddr, setTokenInAddr] = useState(tokens[0]?.address || "");
  const [tokenOutAddr, setTokenOutAddr] = useState(tokens[1]?.address || tokens[0]?.address || "");
  const [amountIn, setAmountIn] = useState("10");
  const [slippageBps, setSlippageBps] = useState(50);

  const tokenIn = useMemo(() => tokens.find((t) => t.address === tokenInAddr) || tokens[0], [tokens, tokenInAddr]);
  const tokenOut = useMemo(
    () => tokens.find((t) => t.address === tokenOutAddr) || tokens[1] || tokens[0],
    [tokens, tokenOutAddr]
  );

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
    setTokenInAddr(tokenOut?.address || "");
    setTokenOutAddr(tokenIn?.address || "");
  };

  const minReceived =
    quote?.minAmountOutRaw && tokenOut
      ? Number(formatUnits(quote.minAmountOutRaw, tokenOut.decimals)).toFixed(6)
      : "—";

  return (
    <section className="space-y-7">
      <div className="rise">
        <h2 className="text-[clamp(34px,5vw,56px)] font-extrabold leading-none tracking-[-0.02em] m-0">
          Swap
          <small className="block text-lg font-normal tracking-normal mt-2.5 text-ink/75">
            {IS_MAINNET
              ? "Live quotes from 0x Swap API on Base Mainnet."
              : "On-chain TokenSwapRouter AMM on Base Sepolia (0.30% pool fee, slippage & deadline protected)."}
          </small>
        </h2>
      </div>

      {isConnected && !isCorrectChain && (
        <div className="ugf-panel max-w-[560px] mx-auto flex flex-wrap items-center justify-between gap-3 bg-yellow">
          <span className="font-bold">Switch to {ACTIVE_CHAIN.name} to swap.</span>
          <button
            type="button"
            onClick={switchToActiveChain}
            disabled={isSwitching}
            className="ugf-btn ugf-btn-dark ugf-btn-sm"
          >
            {isSwitching ? "Switching…" : `Switch to ${ACTIVE_CHAIN.name}`}
          </button>
        </div>
      )}

      <div className="ugf-panel rise max-w-[560px] mx-auto space-y-4">
        {/* Token In */}
        <div className="space-y-1.5">
          <div className="flex justify-between text-sm font-semibold">
            <label htmlFor="swap-in">You pay ({tokenIn?.symbol || "Token A"})</label>
            <span className="text-ink/65">
              Bal: {tokenIn ? tokenIn.balance.toFixed(4) : "0.00"} {tokenIn?.symbol}
            </span>
          </div>
          <div className="grid grid-cols-[1fr_140px] gap-2">
            <input
              id="swap-in"
              type="number"
              min="0"
              step="any"
              value={amountIn}
              onChange={(e) => setAmountIn(e.target.value)}
              placeholder="0.00"
            />
            <select
              aria-label="Token to pay"
              value={tokenIn?.address || ""}
              onChange={(e) => setTokenInAddr(e.target.value)}
            >
              {tokens.map((t) => (
                <option key={t.address} value={t.address}>
                  {t.symbol}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex justify-center">
          <button type="button" onClick={handleFlip} className="ugf-btn ugf-btn-outline ugf-btn-sm">
            ⇅ Flip tokens
          </button>
        </div>

        {/* Token Out */}
        <div className="space-y-1.5">
          <div className="flex justify-between text-sm font-semibold">
            <label htmlFor="swap-out">You receive ({tokenOut?.symbol || "Token B"})</label>
            <span className="text-ink/65">
              Bal: {tokenOut ? tokenOut.balance.toFixed(4) : "0.00"} {tokenOut?.symbol}
            </span>
          </div>
          <div className="grid grid-cols-[1fr_140px] gap-2">
            <input
              id="swap-out"
              readOnly
              value={isQuoting ? "Quoting…" : quote ? quote.amountOutFormatted.toFixed(6) : "0.00"}
            />
            <select
              aria-label="Token to receive"
              value={tokenOut?.address || ""}
              onChange={(e) => setTokenOutAddr(e.target.value)}
            >
              {tokens.map((t) => (
                <option key={t.address} value={t.address}>
                  {t.symbol}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Slippage */}
        <label className="block text-sm font-semibold space-y-1.5">
          <span>Slippage tolerance</span>
          <select value={slippageBps} onChange={(e) => setSlippageBps(Number(e.target.value))}>
            <option value={50}>0.5%</option>
            <option value={100}>1.0%</option>
            <option value={300}>3.0%</option>
          </select>
        </label>

        {/* Quote Breakdown */}
        <div>
          <div className="ugf-row">
            <span>Route</span>
            <b className="font-mono text-sm">
              {quote ? quote.routeSymbols.join(" → ") : `${tokenIn?.symbol || "A"} → ${tokenOut?.symbol || "B"}`}
            </b>
          </div>
          {!IS_MAINNET && (
            <div className="ugf-row">
              <span>Pool fee</span>
              <b>0.30%</b>
            </div>
          )}
          <div className="ugf-row">
            <span>Minimum received</span>
            <b className="font-mono">
              {minReceived} {tokenOut?.symbol || ""}
            </b>
          </div>
        </div>

        {error && (
          <div role="alert" className="rounded-2xl bg-pink p-3 text-sm font-semibold">
            {error}
          </div>
        )}

        {step === SWAP_STEP.CONFIRMED && txHash && (
          <div role="status" className="rounded-2xl bg-aqua p-3 flex items-center justify-between text-sm font-bold">
            <span>Swap confirmed on-chain</span>
            <a href={`${EXPLORER_URL}/tx/${txHash}`} target="_blank" rel="noreferrer" className="underline font-mono">
              View Tx ↗
            </a>
          </div>
        )}

        <button
          type="button"
          onClick={() => executeSwap({ tokenIn, tokenOut, amountInStr: amountIn, slippageBps })}
          disabled={
            !isConnected ||
            !isCorrectChain ||
            isSwapping ||
            !quote ||
            tokenIn?.address === tokenOut?.address
          }
          className="ugf-btn w-full"
        >
          {!isConnected
            ? "Connect wallet to swap"
            : isSwapping
            ? "Simulating & swapping…"
            : `Swap ${tokenIn?.symbol || "A"} → ${tokenOut?.symbol || "B"}`}
        </button>
      </div>
    </section>
  );
}
