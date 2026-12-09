import { useState, useCallback } from "react";
import { Contract, parseUnits, Interface } from "ethers";
import { useWalletClient, usePublicClient } from "wagmi";
import { isAddress } from "viem";
import { UGFClient, TYI_USD_PAYMENT_COIN } from "@tychilabs/ugf-testnet-js";
import {
  BADGE_NFT_ADDRESS,
  BADGE_NFT_V2_ABI,
  PAYMENT_TOKEN_ADDRESS,
  ERC20_ABI,
} from "../config/contracts.js";
import { ACTIVE_CHAIN_ID, IS_MAINNET } from "../config/networks.js";
import { PAYMENT_TOKEN } from "../config/tokens.js";
import { createLogger } from "../utils/logger.js";
import { walletClientToSigner } from "../utils/walletClientToSigner.js";

export const MINT_STEP = {
  IDLE: 0,
  SIMULATE: 1,
  APPROVE: 2,
  SPONSOR: 3,
  EXECUTE: 4,
  CONFIRMED: 5,
};

export function useUGFMint({ onSuccess } = {}) {
  const [step, setStep] = useState(MINT_STEP.IDLE);
  const [logs, setLogs] = useState([]);
  const [txHash, setTxHash] = useState(null);
  const [tokenId, setTokenId] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  const { data: walletClient } = useWalletClient();
  const publicClient = usePublicClient();
  const log = useCallback((...args) => createLogger(setLogs)(...args), []);

  const mint = useCallback(
    async (selectedTier, { useGasless = !IS_MAINNET } = {}) => {
      if (!walletClient || !publicClient || isLoading) return;
      if (!isAddress(BADGE_NFT_ADDRESS)) {
        setError("Set VITE_BADGE_NFT_ADDRESS in .env after deploying contracts.");
        return;
      }

      setIsLoading(true);
      setError(null);
      setLogs([]);
      setTxHash(null);
      setTokenId(null);

      try {
        const signer = await walletClientToSigner(walletClient);
        const userAddress = await signer.getAddress();
        const tierId = Number(selectedTier?.tierId ?? 0);
        const feeRaw = parseUnits(String(selectedTier?.priceUSD ?? 0.08), PAYMENT_TOKEN.decimals);

        // 1. Check balance & allowance
        setStep(MINT_STEP.SIMULATE);
        log(`Checking ${PAYMENT_TOKEN.symbol} balance & allowance for Tier #${tierId} (${selectedTier.name})…`, "info", "GUARD");

        const [balance, allowance, ethBal] = await Promise.all([
          publicClient.readContract({
            address: PAYMENT_TOKEN_ADDRESS,
            abi: ERC20_ABI,
            functionName: "balanceOf",
            args: [userAddress],
          }),
          publicClient.readContract({
            address: PAYMENT_TOKEN_ADDRESS,
            abi: ERC20_ABI,
            functionName: "allowance",
            args: [userAddress, BADGE_NFT_ADDRESS],
          }),
          publicClient.getBalance({ address: userAddress }),
        ]);

        if (balance < feeRaw) {
          throw new Error(`Insufficient ${PAYMENT_TOKEN.symbol}: need ${selectedTier.priceDisplay}, fund wallet first.`);
        }

        // 2. Approve payment token if needed
        if (allowance < feeRaw) {
          setStep(MINT_STEP.APPROVE);
          log(`Approving ${selectedTier.priceDisplay} ${PAYMENT_TOKEN.symbol} for BadgeNFTv2…`, "warn", "APPROVE");
          const approveHash = await walletClient.writeContract({
            address: PAYMENT_TOKEN_ADDRESS,
            abi: ERC20_ABI,
            functionName: "approve",
            args: [BADGE_NFT_ADDRESS, feeRaw],
            chainId: ACTIVE_CHAIN_ID,
          });
          await publicClient.waitForTransactionReceipt({ hash: approveHash });
          log(`Exact-amount approval confirmed (${approveHash.slice(0, 12)}…)`, "success", "OK");
        }

        // 3. Pre-sign simulation guard
        log("Running pre-sign EVM simulation…", "info", "SIMULATE");
        await publicClient.simulateContract({
          account: userAddress,
          address: BADGE_NFT_ADDRESS,
          abi: BADGE_NFT_V2_ABI,
          functionName: "mintBadge",
          args: [tierId],
        });
        log("Simulation passed: 0 revert risk detected.", "success", "OK");

        let confirmedHash;
        if (useGasless && !IS_MAINNET && ethBal === 0n) {
          setStep(MINT_STEP.SPONSOR);
          log("0 ETH detected — requesting UGF JIT gas sponsorship…", "info", "UGF");
          const ugf = new UGFClient();
          await ugf.auth.login(signer);
          const nftContract = new Contract(BADGE_NFT_ADDRESS, BADGE_NFT_V2_ABI, signer);
          const txData = await nftContract.mintBadge.populateTransaction(tierId);

          const quote = await ugf.quote.get({
            payment_coin: TYI_USD_PAYMENT_COIN,
            payer_address: userAddress,
            tx_object: JSON.stringify({ to: txData.to, data: txData.data, value: "0" }),
            dest_chain_id: String(ACTIVE_CHAIN_ID),
          });
          log(`UGF quote received (${quote.payment_amount} fee units). Signing x402 intent…`, "warn", "x402");
          await ugf.payment.x402.signAndSubmit(quote, signer, signer.provider);

          setStep(MINT_STEP.EXECUTE);
          const execRes = await ugf.chains.evm.sponsorAndExecute(quote.digest, signer, async () => ({
            to: BADGE_NFT_ADDRESS,
            data: txData.data,
          }));
          confirmedHash = execRes.userTxHash;
        } else {
          setStep(MINT_STEP.EXECUTE);
          log("Broadcasting mintBadge() natively from EOA…", "info", "EXECUTE");
          confirmedHash = await walletClient.writeContract({
            address: BADGE_NFT_ADDRESS,
            abi: BADGE_NFT_V2_ABI,
            functionName: "mintBadge",
            args: [tierId],
            chainId: ACTIVE_CHAIN_ID,
          });
        }

        setTxHash(confirmedHash);
        const receipt = await publicClient.waitForTransactionReceipt({ hash: confirmedHash });

        // Extract tokenId from BadgeMinted event
        const iface = new Interface(BADGE_NFT_V2_ABI);
        for (const rLog of receipt.logs || []) {
          try {
            const parsed = iface.parseLog({ topics: rLog.topics, data: rLog.data });
            if (parsed?.name === "BadgeMinted") {
              setTokenId(parsed.args.tokenId.toString());
              break;
            }
          } catch {
            // ignore unrelated logs
          }
        }

        setStep(MINT_STEP.CONFIRMED);
        log(`NFT minted! Tx confirmed: ${confirmedHash.slice(0, 14)}…`, "success", "CONFIRMED");
        if (onSuccess) onSuccess(confirmedHash);
      } catch (err) {
        const msg = err?.shortMessage || err?.message || String(err);
        setError(msg);
        log(`Mint failed: ${msg}`, "error", "ERROR");
        setStep(MINT_STEP.IDLE);
      } finally {
        setIsLoading(false);
      }
    },
    [walletClient, publicClient, isLoading, log, onSuccess]
  );

  const reset = useCallback(() => {
    setStep(MINT_STEP.IDLE);
    setLogs([]);
    setTxHash(null);
    setTokenId(null);
    setError(null);
  }, []);

  return { step, logs, txHash, tokenId, isLoading, error, mint, reset };
}
