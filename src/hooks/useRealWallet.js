import { useState, useEffect, useCallback, useMemo } from "react";
import {
  useAccount,
  useBalance,
  useReadContracts,
  useSwitchChain,
  useWriteContract,
  usePublicClient,
} from "wagmi";
import { formatUnits, isAddress, zeroAddress } from "viem";
import { ACTIVE_CHAIN_ID, IS_MAINNET } from "../config/networks.js";
import { TOKENS, PAYMENT_TOKEN } from "../config/tokens.js";
import {
  ERC20_ABI,
  BADGE_NFT_ADDRESS,
  SWAP_ROUTER_ADDRESS,
  AUCTION_ESCROW_ADDRESS,
} from "../config/contracts.js";

const COINGECKO_IDS = [...new Set(["ethereum", ...TOKENS.map((t) => t.id)])].join(",");

export function useRealWallet() {
  const { address, isConnected, chainId } = useAccount();
  const { switchChain, isPending: isSwitching } = useSwitchChain();
  const { writeContractAsync } = useWriteContract();
  const publicClient = usePublicClient();

  const [prices, setPrices] = useState({ "usd-coin": 1, ethereum: 3000, bitcoin: 90000, solana: 150 });
  const [lastPriceSync, setLastPriceSync] = useState(null);
  const [txHistory, setTxHistory] = useState([]);

  const isCorrectChain = chainId === ACTIVE_CHAIN_ID;
  const shortAddress = address ? `${address.slice(0, 6)}…${address.slice(-4)}` : "";

  const { data: ethBalanceData, refetch: refetchEth } = useBalance({
    address,
    chainId: ACTIVE_CHAIN_ID,
    query: { enabled: !!address, refetchInterval: 6000 },
  });

  const activeTokens = useMemo(
    () => TOKENS.filter((t) => isAddress(t.address) && t.address !== zeroAddress),
    []
  );

  // Multicall all token balances in one RPC roundtrip
  const balanceContracts = useMemo(() => {
    if (!address) return [];
    return activeTokens.map((t) => ({
      address: t.address,
      abi: ERC20_ABI,
      functionName: "balanceOf",
      args: [address],
      chainId: ACTIVE_CHAIN_ID,
    }));
  }, [address, activeTokens]);

  const { data: tokenBalancesRaw, refetch: refetchTokens } = useReadContracts({
    contracts: balanceContracts,
    query: { enabled: !!address && balanceContracts.length > 0, refetchInterval: 6000 },
  });

  // Multicall allowances for active spenders (Security Allowance Manager)
  const allowancePairs = useMemo(() => {
    if (!address) return [];
    const spenders = [
      { label: "BadgeNFT v2", address: BADGE_NFT_ADDRESS },
      { label: "TokenSwapRouter", address: SWAP_ROUTER_ADDRESS },
      { label: "AuctionEscrow", address: AUCTION_ESCROW_ADDRESS },
    ].filter((s) => isAddress(s.address));

    const pairs = [];
    for (const token of activeTokens) {
      for (const spender of spenders) {
        pairs.push({ token, spender });
      }
    }
    return pairs;
  }, [address, activeTokens]);

  const { data: allowancesRaw, refetch: refetchAllowances } = useReadContracts({
    contracts: allowancePairs.map(({ token, spender }) => ({
      address: token.address,
      abi: ERC20_ABI,
      functionName: "allowance",
      args: [address, spender.address],
      chainId: ACTIVE_CHAIN_ID,
    })),
    query: { enabled: !!address && allowancePairs.length > 0, refetchInterval: 10000 },
  });

  // Fetch live USD market prices
  useEffect(() => {
    let active = true;
    const syncPrices = async () => {
      try {
        const res = await fetch(
          `https://api.coingecko.com/api/v3/simple/price?ids=${COINGECKO_IDS}&vs_currencies=usd`
        );
        if (!res.ok) return;
        const data = await res.json();
        if (!active) return;
        setPrices((prev) => {
          const next = { ...prev };
          for (const [k, v] of Object.entries(data)) {
            if (v?.usd) next[k] = v.usd;
          }
          return next;
        });
        setLastPriceSync(new Date());
      } catch {
        // Keep last cached oracle price on rate limit
      }
    };
    syncPrices();
    const timer = setInterval(syncPrices, 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const portfolio = useMemo(() => {
    const ethRaw = ethBalanceData?.value ?? 0n;
    const ethFormatted = Number(formatUnits(ethRaw, 18));
    const ethUsd = ethFormatted * (prices.ethereum || 0);

    const tokenList = activeTokens.map((token, idx) => {
      const raw = tokenBalancesRaw?.[idx]?.result ?? 0n;
      const formatted = Number(formatUnits(raw, token.decimals));
      const priceUsd = token.isStable ? 1 : prices[token.id] || 0;
      const valueUsd = formatted * priceUsd;
      return {
        ...token,
        rawBalance: raw,
        balance: formatted,
        priceUsd,
        valueUsd,
      };
    });

    const totalUsd = ethUsd + tokenList.reduce((acc, t) => acc + t.valueUsd, 0);
    return { ethRaw, ethFormatted, ethUsd, tokens: tokenList, totalUsd };
  }, [ethBalanceData, activeTokens, tokenBalancesRaw, prices]);

  const activeAllowances = useMemo(() => {
    return allowancePairs
      .map((pair, idx) => {
        const raw = allowancesRaw?.[idx]?.result ?? 0n;
        return {
          token: pair.token,
          spender: pair.spender,
          allowanceRaw: raw,
          allowanceFormatted: formatUnits(raw, pair.token.decimals),
        };
      })
      .filter((a) => a.allowanceRaw > 0n);
  }, [allowancePairs, allowancesRaw]);

  const refetchAll = useCallback(() => {
    refetchEth();
    refetchTokens();
    refetchAllowances();
  }, [refetchEth, refetchTokens, refetchAllowances]);

  const recordTx = useCallback((label, hash, status = "confirmed") => {
    setTxHistory((prev) => [{ label, hash, status, time: new Date().toLocaleTimeString() }, ...prev].slice(0, 15));
  }, []);

  const switchToActiveChain = useCallback(() => {
    switchChain({ chainId: ACTIVE_CHAIN_ID });
  }, [switchChain]);

  const revokeAllowance = useCallback(
    async (tokenAddress, spenderAddress) => {
      const hash = await writeContractAsync({
        address: tokenAddress,
        abi: ERC20_ABI,
        functionName: "approve",
        args: [spenderAddress, 0n],
        chainId: ACTIVE_CHAIN_ID,
      });
      await publicClient.waitForTransactionReceipt({ hash });
      recordTx("Revoked Token Allowance", hash);
      refetchAllowances();
      return hash;
    },
    [writeContractAsync, publicClient, recordTx, refetchAllowances]
  );

  const claimStagingFaucet = useCallback(
    async (tokenAddress = PAYMENT_TOKEN.address) => {
      if (IS_MAINNET) throw new Error("Faucet is only available in Base Sepolia staging mode");
      const hash = await writeContractAsync({
        address: tokenAddress,
        abi: ERC20_ABI,
        functionName: "faucet",
        chainId: ACTIVE_CHAIN_ID,
      });
      await publicClient.waitForTransactionReceipt({ hash });
      recordTx("Staging Faucet Claim", hash);
      refetchAll();
      return hash;
    },
    [writeContractAsync, publicClient, recordTx, refetchAll]
  );

  const paymentTokenEntry = portfolio.tokens.find(
    (t) => t.address.toLowerCase() === PAYMENT_TOKEN.address.toLowerCase()
  );

  return {
    address,
    shortAddress,
    isConnected,
    chainId,
    isCorrectChain,
    isSwitching,
    switchToActiveChain,
    portfolio,
    paymentBalance: paymentTokenEntry?.balance ?? 0,
    paymentBalanceRaw: paymentTokenEntry?.rawBalance ?? 0n,
    activeAllowances,
    prices,
    lastPriceSync,
    txHistory,
    recordTx,
    refetchAll,
    revokeAllowance,
    claimStagingFaucet,
  };
}
