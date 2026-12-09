import { useState, useCallback } from "react";
import { useWalletClient, usePublicClient, useAccount } from "wagmi";
import { parseUnits, formatUnits, isAddress, zeroAddress } from "viem";
import {
  SWAP_ROUTER_ADDRESS,
  SWAP_ROUTER_ABI,
  ERC20_ABI,
  PAYMENT_TOKEN_ADDRESS,
} from "../config/contracts.js";
import { ACTIVE_CHAIN_ID, IS_MAINNET } from "../config/networks.js";
import { createLogger } from "../utils/logger.js";

export const SWAP_STEP = {
  IDLE: 0,
  QUOTE: 1,
  APPROVE: 2,
  SIMULATE: 3,
  EXECUTE: 4,
  CONFIRMED: 5,
};

export function useTokenSwap({ prices = {}, onSuccess } = {}) {
  const { address } = useAccount();
  const { data: walletClient } = useWalletClient();
  const publicClient = usePublicClient();

  const [step, setStep] = useState(SWAP_STEP.IDLE);
  const [logs, setLogs] = useState([]);
  const [quote, setQuote] = useState(null);
  const [txHash, setTxHash] = useState(null);
  const [isQuoting, setIsQuoting] = useState(false);
  const [isSwapping, setIsSwapping] = useState(false);
  const [error, setError] = useState(null);

  const log = useCallback((...args) => createLogger(setLogs)(...args), []);

  const fetchQuote = useCallback(
    async ({ tokenIn, tokenOut, amountInStr, slippageBps = 50 }) => {
      setError(null);
      if (!tokenIn || !tokenOut || tokenIn.address === tokenOut.address) {
        setQuote(null);
        return null;
      }
      const num = Number(amountInStr);
      if (!Number.isFinite(num) || num <= 0) {
        setQuote(null);
        return null;
      }

      setIsQuoting(true);
      try {
        const amountInRaw = parseUnits(String(num), tokenIn.decimals);

        if (IS_MAINNET) {
          const params = new URLSearchParams({
            sellToken: tokenIn.address,
            buyToken: tokenOut.address,
            sellAmount: amountInRaw.toString(),
            slippageBps: String(slippageBps),
          });
          if (address) params.set("taker", address);
          const res = await fetch(`/api/swap/quote?${params.toString()}`);
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || "Mainnet aggregator quote failed");

          const outNum = Number(formatUnits(BigInt(data.buyAmount), tokenOut.decimals));
          const parsed = {
            mode: "0x-mainnet",
            amountInRaw,
            amountOutRaw: BigInt(data.buyAmount),
            minAmountOutRaw: BigInt(data.minBuyAmount || data.buyAmount),
            amountOutFormatted: outNum,
            routeSymbols: [tokenIn.symbol, tokenOut.symbol],
            txRequest: data.transaction,
            allowanceTarget: data.issues?.allowance?.spender || data.allowanceTarget,
          };
          setQuote(parsed);
          return parsed;
        }

        if (!isAddress(SWAP_ROUTER_ADDRESS) || tokenIn.address === zeroAddress || tokenOut.address === zeroAddress) {
          throw new Error("Deploy contracts first and set VITE_SWAP_ROUTER_ADDRESS & token addresses in .env");
        }

        // Try direct pool [A, B], fall back to 2-hop [A, USDC, B]
        let path = [tokenIn.address, tokenOut.address];
        let routeSymbols = [tokenIn.symbol, tokenOut.symbol];
        let amountsOut;
        try {
          amountsOut = await publicClient.readContract({
            address: SWAP_ROUTER_ADDRESS,
            abi: SWAP_ROUTER_ABI,
            functionName: "getAmountsOut",
            args: [amountInRaw, path],
          });
        } catch {
          if (
            tokenIn.address.toLowerCase() !== PAYMENT_TOKEN_ADDRESS.toLowerCase() &&
            tokenOut.address.toLowerCase() !== PAYMENT_TOKEN_ADDRESS.toLowerCase()
          ) {
            path = [tokenIn.address, PAYMENT_TOKEN_ADDRESS, tokenOut.address];
            routeSymbols = [tokenIn.symbol, "USDC", tokenOut.symbol];
            amountsOut = await publicClient.readContract({
              address: SWAP_ROUTER_ADDRESS,
              abi: SWAP_ROUTER_ABI,
              functionName: "getAmountsOut",
              args: [amountInRaw, path],
            });
          } else {
            throw new Error("No liquidity pool found for selected pair");
          }
        }

        const amountOutRaw = amountsOut[amountsOut.length - 1];
        const minAmountOutRaw = (amountOutRaw * BigInt(10000 - slippageBps)) / 10000n;
        const outFormatted = Number(formatUnits(amountOutRaw, tokenOut.decimals));

        // Estimate price impact against spot oracle if available
        const inUsd = num * (tokenIn.isStable ? 1 : prices[tokenIn.id] || 0);
        const outUsd = outFormatted * (tokenOut.isStable ? 1 : prices[tokenOut.id] || 0);
        const priceImpactPct = inUsd > 0 && outUsd > 0 ? Math.max(0, ((inUsd - outUsd) / inUsd) * 100) : 0;

        const parsed = {
          mode: "amm-staging",
          path,
          routeSymbols,
          amountInRaw,
          amountOutRaw,
          minAmountOutRaw,
          amountOutFormatted: outFormatted,
          priceImpactPct,
          allowanceTarget: SWAP_ROUTER_ADDRESS,
        };
        setQuote(parsed);
        return parsed;
      } catch (err) {
        setQuote(null);
        setError(err?.shortMessage || err?.message || "Failed to fetch swap quote");
        return null;
      } finally {
        setIsQuoting(false);
      }
    },
    [address, publicClient, prices]
  );

  const executeSwap = useCallback(
    async ({ tokenIn, tokenOut, amountInStr, slippageBps = 50, deadlineMinutes = 10 }) => {
      if (!walletClient || !publicClient || !address || isSwapping) return;

      setIsSwapping(true);
      setError(null);
      setLogs([]);
      setTxHash(null);

      try {
        setStep(SWAP_STEP.QUOTE);
        log(`Fetching executable ${tokenIn.symbol} → ${tokenOut.symbol} route…`, "info", "QUOTE");
        const activeQuote = await fetchQuote({ tokenIn, tokenOut, amountInStr, slippageBps });
        if (!activeQuote) throw new Error("Unable to quote swap pair");

        log(
          `Route: ${activeQuote.routeSymbols.join(" → ")} | Expected: ${activeQuote.amountOutFormatted.toFixed(6)} ${tokenOut.symbol}`,
          "success",
          "OK"
        );

        const spender = activeQuote.allowanceTarget;
        const currentAllowance = await publicClient.readContract({
          address: tokenIn.address,
          abi: ERC20_ABI,
          functionName: "allowance",
          args: [address, spender],
        });

        if (currentAllowance < activeQuote.amountInRaw) {
          setStep(SWAP_STEP.APPROVE);
          log(`Approving exact ${amountInStr} ${tokenIn.symbol} for router…`, "warn", "APPROVE");
          const approveHash = await walletClient.writeContract({
            address: tokenIn.address,
            abi: ERC20_ABI,
            functionName: "approve",
            args: [spender, activeQuote.amountInRaw],
            chainId: ACTIVE_CHAIN_ID,
          });
          await publicClient.waitForTransactionReceipt({ hash: approveHash });
          log("Approval confirmed.", "success", "OK");
        }

        let hash;
        if (activeQuote.mode === "0x-mainnet") {
          setStep(SWAP_STEP.EXECUTE);
          log("Executing 0x aggregated mainnet swap…", "info", "EXECUTE");
          hash = await walletClient.sendTransaction({
            to: activeQuote.txRequest.to,
            data: activeQuote.txRequest.data,
            value: BigInt(activeQuote.txRequest.value || 0),
            chainId: ACTIVE_CHAIN_ID,
          });
        } else {
          const deadline = BigInt(Math.floor(Date.now() / 1000) + deadlineMinutes * 60);
          setStep(SWAP_STEP.SIMULATE);
          log(`Simulating swap with ${(slippageBps / 100).toFixed(2)}% slippage guard…`, "info", "SIMULATE");
          await publicClient.simulateContract({
            account: address,
            address: SWAP_ROUTER_ADDRESS,
            abi: SWAP_ROUTER_ABI,
            functionName: "swapExactTokensForTokens",
            args: [activeQuote.path, activeQuote.amountInRaw, activeQuote.minAmountOutRaw, address, deadline],
          });
          log("Pre-sign simulation passed.", "success", "OK");

          setStep(SWAP_STEP.EXECUTE);
          log("Broadcasting atomic Token A → Token B swap…", "info", "EXECUTE");
          hash = await walletClient.writeContract({
            address: SWAP_ROUTER_ADDRESS,
            abi: SWAP_ROUTER_ABI,
            functionName: "swapExactTokensForTokens",
            args: [activeQuote.path, activeQuote.amountInRaw, activeQuote.minAmountOutRaw, address, deadline],
            chainId: ACTIVE_CHAIN_ID,
          });
        }

        setTxHash(hash);
        await publicClient.waitForTransactionReceipt({ hash });
        setStep(SWAP_STEP.CONFIRMED);
        log(`Swap confirmed on-chain: ${hash.slice(0, 14)}…`, "success", "CONFIRMED");
        if (onSuccess) onSuccess(hash);
      } catch (err) {
        const msg = err?.shortMessage || err?.message || String(err);
        setError(msg);
        log(`Swap aborted: ${msg}`, "error", "ERROR");
        setStep(SWAP_STEP.IDLE);
      } finally {
        setIsSwapping(false);
      }
    },
    [walletClient, publicClient, address, isSwapping, fetchQuote, log, onSuccess]
  );

  return { step, logs, quote, txHash, isQuoting, isSwapping, error, fetchQuote, executeSwap };
}
