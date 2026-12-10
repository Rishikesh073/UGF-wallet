import { useState, useEffect, useMemo } from "react";
import { useReadContract, useReadContracts } from "wagmi";
import { formatUnits, isAddress } from "viem";
import { NFT_CATALOG, DEFAULT_NFT } from "../config/nftCatalog.js";
import { BADGE_NFT_ADDRESS, BADGE_NFT_V2_ABI, ERC20_ABI, PAYMENT_TOKEN_ADDRESS } from "../config/contracts.js";
import { ACTIVE_CHAIN, ACTIVE_CHAIN_ID, EXPLORER_URL, IS_MAINNET } from "../config/networks.js";
import { PAYMENT_TOKEN } from "../config/tokens.js";
import { useUGFMint, MINT_STEP } from "../hooks/useUGFMint.js";

const TIER_STYLES = [
  { bg: "#ece9ff", rot: "-2deg" },
  { bg: "#a9f0ff", rot: "2deg" },
  { bg: "#ffc4e1", rot: "-2deg" },
  { bg: "#ffd23f", rot: "2deg" },
];

export default function RightPanel({ wallet, onStepChange, onLogsChange, onOpenOnRamp, onNavigate }) {
  const [selectedTier, setSelectedTier] = useState(DEFAULT_NFT);
  const {
    address,
    isConnected,
    isCorrectChain,
    switchToActiveChain,
    isSwitching,
    portfolio,
    paymentBalance,
    refetchAll,
    recordTx,
  } = wallet;

  const { step, logs, txHash, tokenId, isLoading, error, mint, reset } = useUGFMint({
    onSuccess: (hash) => {
      recordTx(`Minted ${selectedTier.name}`, hash);
      refetchAll();
    },
  });

  // Live BadgeNFTv2 allowance for the connected wallet
  const { data: nftAllowanceRaw, refetch: refetchAllowance } = useReadContract({
    address: PAYMENT_TOKEN_ADDRESS,
    abi: ERC20_ABI,
    functionName: "allowance",
    args: address && isAddress(BADGE_NFT_ADDRESS) ? [address, BADGE_NFT_ADDRESS] : undefined,
    chainId: ACTIVE_CHAIN_ID,
    query: { enabled: !!address && isAddress(BADGE_NFT_ADDRESS), refetchInterval: 6000 },
  });

  const nftAllowanceFormatted =
    nftAllowanceRaw !== undefined ? Number(formatUnits(nftAllowanceRaw, PAYMENT_TOKEN.decimals)).toFixed(4) : "0.0000";

  // Read live on-chain tier supply (mintedCount & maxSupply) from BadgeNFTv2
  const tierContracts = useMemo(() => {
    if (!isAddress(BADGE_NFT_ADDRESS)) return [];
    return NFT_CATALOG.map((t) => ({
      address: BADGE_NFT_ADDRESS,
      abi: BADGE_NFT_V2_ABI,
      functionName: "tiers",
      args: [t.tierId],
      chainId: ACTIVE_CHAIN_ID,
    }));
  }, []);

  const { data: onchainTiers } = useReadContracts({
    contracts: tierContracts,
    query: { enabled: tierContracts.length > 0, refetchInterval: 10000 },
  });

  useEffect(() => {
    if (onStepChange) onStepChange(step);
  }, [step, onStepChange]);

  useEffect(() => {
    if (onLogsChange) onLogsChange(logs);
  }, [logs, onLogsChange]);

  const handleRefreshBalances = () => {
    refetchAll();
    refetchAllowance();
  };

  return (
    <section className="space-y-7">
      <div className="rise flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-[clamp(34px,5vw,56px)] font-extrabold leading-none tracking-[-0.02em] m-0">
            Mint a badge
            <small className="block text-lg font-normal tracking-normal mt-2.5 text-ink/75">
              {IS_MAINNET
                ? `Fixed minting currency: ${PAYMENT_TOKEN.symbol} on Base Mainnet.`
                : `Fixed minting currency: public Base Sepolia ${PAYMENT_TOKEN.symbol} (${PAYMENT_TOKEN_ADDRESS.slice(0, 6)}…${PAYMENT_TOKEN_ADDRESS.slice(-4)}).`}
            </small>
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={onOpenOnRamp} className="ugf-btn ugf-btn-sm">
            {IS_MAINNET ? "Add funds" : "Get USDC / ETH from Faucet"}
          </button>
        </div>
      </div>

      {/* Wallet Balance Checker */}
      <div className="ugf-panel rise space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-[22px] font-extrabold m-0">Wallet Balance Checker</h3>
            <p className="text-xs font-mono text-ink/65 m-0 mt-1">
              {isConnected ? `${address} · ${ACTIVE_CHAIN.name}` : "Wallet not connected"}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleRefreshBalances}
              disabled={!isConnected}
              className="ugf-btn ugf-btn-outline ugf-btn-sm"
            >
              Refresh balances
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl bg-lavender p-4">
            <span className="text-xs font-bold uppercase text-ink/65 block">
              Mint Currency ({PAYMENT_TOKEN.symbol})
            </span>
            <b className="text-2xl font-extrabold font-mono mt-1 block">
              {isConnected ? `${paymentBalance.toFixed(4)} ${PAYMENT_TOKEN.symbol}` : "—"}
            </b>
          </div>

          <div className="rounded-2xl bg-aqua p-4">
            <span className="text-xs font-bold uppercase text-ink/65 block">Gas Balance (ETH)</span>
            <b className="text-2xl font-extrabold font-mono mt-1 block">
              {isConnected ? `${portfolio.ethFormatted.toFixed(5)} ETH` : "—"}
            </b>
          </div>

          <div className="rounded-2xl bg-surface-input p-4">
            <span className="text-xs font-bold uppercase text-ink/65 block">BadgeNFT Allowance</span>
            <b className="text-2xl font-extrabold font-mono mt-1 block">
              {isConnected ? `${nftAllowanceFormatted} ${PAYMENT_TOKEN.symbol}` : "—"}
            </b>
          </div>
        </div>
      </div>

      {!isConnected && (
        <div className="ugf-panel text-sm font-semibold bg-lavender">
          Connect your wallet in the header to mint a badge on {ACTIVE_CHAIN.name}.
        </div>
      )}

      {isConnected && !isCorrectChain && (
        <div className="ugf-panel flex flex-wrap items-center justify-between gap-3 bg-yellow">
          <span className="font-bold">Wrong network. Switch to {ACTIVE_CHAIN.name} to mint.</span>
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

      {/* Four Tier Cards */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-7">
        {NFT_CATALOG.map((tier, idx) => {
          const style = TIER_STYLES[idx % TIER_STYLES.length];
          const active = selectedTier.id === tier.id;
          const chainData = onchainTiers?.[idx]?.result;
          const mintedCount = chainData ? Number(chainData[4]) : null;
          const maxSupplyNum = chainData ? Number(chainData[3]) : null;
          const supplyLabel =
            mintedCount !== null
              ? maxSupplyNum === 0
                ? `${mintedCount} minted · Unlimited`
                : `${mintedCount} / ${maxSupplyNum} minted`
              : `${tier.rarity}, ${tier.maxSupply === "Unlimited" ? "unlimited" : `${tier.maxSupply} max`}`;

          return (
            <article
              key={tier.id}
              className={`ugf-card rise ${active ? "ring-4 ring-ink" : ""}`}
              style={{ background: style.bg, "--r": style.rot }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="px-2.5 py-1 rounded-full text-xs font-extrabold bg-white/75 text-ink">
                  {tier.rarity}
                </span>
                <b className="text-lg">
                  {tier.priceUSD.toFixed(2)} {PAYMENT_TOKEN.symbol}
                </b>
              </div>

              <strong className="text-[28px] leading-[1.08]">{tier.name}</strong>
              <p className="text-sm text-ink/80 m-0">{tier.description}</p>
              <span className="text-xs font-semibold text-ink/75">{supplyLabel}</span>

              <div className="mt-auto pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTier(tier);
                    mint(tier);
                  }}
                  disabled={!isConnected || !isCorrectChain || isLoading}
                  className="ugf-btn ugf-btn-dark ugf-btn-sm w-full"
                >
                  {isLoading && active ? "Minting…" : `Mint ${tier.name}`}
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Status / Receipt */}
      {error && (
        <div role="alert" className="ugf-panel bg-pink text-ink font-semibold">
          {error}
        </div>
      )}

      {step === MINT_STEP.CONFIRMED && txHash && (
        <div role="status" className="ugf-panel bg-aqua flex flex-wrap items-center justify-between gap-4">
          <div>
            <b className="text-lg block">
              Minted {selectedTier.name} {tokenId ? `#${tokenId}` : ""}
            </b>
            <a
              href={`${EXPLORER_URL}/tx/${txHash}`}
              target="_blank"
              rel="noreferrer"
              className="text-sm font-mono font-bold underline"
            >
              View transaction on explorer ↗
            </a>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => onNavigate("my-nfts")} className="ugf-btn ugf-btn-dark ugf-btn-sm">
              View in My NFTs
            </button>
            <button type="button" onClick={reset} className="ugf-btn ugf-btn-outline ugf-btn-sm">
              Mint another
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
