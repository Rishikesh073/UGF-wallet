import { useState, useEffect, useCallback } from "react";
import { useAccount, usePublicClient } from "wagmi";
import { isAddress } from "viem";
import { BADGE_NFT_ADDRESS, BADGE_NFT_V2_ABI } from "../config/contracts.js";
import { ACTIVE_CHAIN, ACTIVE_CHAIN_ID } from "../config/networks.js";

const CARD_COLORS = [
  { bg: "#ffd23f", rot: "-2deg" },
  { bg: "#a9f0ff", rot: "2deg" },
  { bg: "#ffc4e1", rot: "-2deg" },
  { bg: "#ece9ff", rot: "2deg" },
];

export default function MyNFTs({ onStartAuction, onNavigate }) {
  const { address, isConnected } = useAccount();
  const publicClient = usePublicClient({ chainId: ACTIVE_CHAIN_ID });

  const [nfts, setNfts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const loadNFTs = useCallback(async () => {
    if (!address || !publicClient || !isAddress(BADGE_NFT_ADDRESS)) {
      setNfts([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const bal = await publicClient.readContract({
        address: BADGE_NFT_ADDRESS,
        abi: BADGE_NFT_V2_ABI,
        functionName: "balanceOf",
        args: [address],
      });
      const count = Number(bal);
      const items = [];
      for (let i = 0; i < count; i++) {
        const tokenId = await publicClient.readContract({
          address: BADGE_NFT_ADDRESS,
          abi: BADGE_NFT_V2_ABI,
          functionName: "tokenOfOwnerByIndex",
          args: [address, BigInt(i)],
        });
        let name = `UGF Badge #${tokenId}`;
        let rarity = "Badge";
        try {
          const uri = await publicClient.readContract({
            address: BADGE_NFT_ADDRESS,
            abi: BADGE_NFT_V2_ABI,
            functionName: "tokenURI",
            args: [tokenId],
          });
          if (uri.startsWith("data:application/json;base64,")) {
            const parsed = JSON.parse(atob(uri.split(",")[1]));
            name = parsed.name || name;
            const rarityAttr = parsed.attributes?.find((a) => a.trait_type === "Rarity");
            if (rarityAttr?.value) rarity = rarityAttr.value;
          }
        } catch {
          // keep fallback name
        }
        items.push({ tokenId: tokenId.toString(), name, rarity });
      }
      setNfts(items);
    } catch (err) {
      setError(err?.shortMessage || err?.message || "Failed loading NFTs");
    } finally {
      setLoading(false);
    }
  }, [address, publicClient]);

  useEffect(() => {
    loadNFTs();
  }, [loadNFTs]);

  if (!isConnected) {
    return (
      <section className="space-y-6">
        <h2 className="rise text-[clamp(34px,5vw,56px)] font-extrabold leading-none tracking-[-0.02em] m-0">
          My NFTs
          <small className="block text-lg font-normal tracking-normal mt-2.5 text-ink/75">
            Connect your wallet on {ACTIVE_CHAIN.name} to view your BadgeNFT v2 collection.
          </small>
        </h2>
        <div className="ugf-panel rise text-center py-12">
          <p className="text-base text-ink/75 m-0">
            Connect a wallet in the header to inspect owned badges and start an escrow auction.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-7">
      <div className="rise flex flex-wrap items-end justify-between gap-4">
        <h2 className="text-[clamp(34px,5vw,56px)] font-extrabold leading-none tracking-[-0.02em] m-0">
          My NFTs
          <small className="block text-lg font-normal tracking-normal mt-2.5 text-ink/75">
            {nfts.length} {nfts.length === 1 ? "badge" : "badges"} owned on {ACTIVE_CHAIN.name} ·{" "}
            <span className="font-mono text-sm">
              {BADGE_NFT_ADDRESS.slice(0, 6)}…{BADGE_NFT_ADDRESS.slice(-4)}
            </span>
          </small>
        </h2>
        <button type="button" onClick={loadNFTs} disabled={loading} className="ugf-btn ugf-btn-outline ugf-btn-sm">
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      {error && (
        <div role="alert" className="ugf-panel bg-pink font-semibold">
          {error}
        </div>
      )}

      {loading && nfts.length === 0 ? (
        <div className="ugf-panel text-center py-12 text-ink/70">Loading your badges…</div>
      ) : nfts.length === 0 ? (
        <div className="ugf-panel rise text-center py-12 space-y-4">
          <p className="text-base text-ink/75 m-0">No BadgeNFT v2 tokens found in your wallet yet.</p>
          <button type="button" onClick={() => onNavigate("mint")} className="ugf-btn ugf-btn-sm">
            Mint your first badge
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-7">
          {nfts.map((nft, idx) => {
            const style = CARD_COLORS[idx % CARD_COLORS.length];
            return (
              <article
                key={nft.tokenId}
                className="ugf-card"
                style={{ background: style.bg, "--r": style.rot }}
              >
                <strong className="text-[28px] leading-tight">{nft.name}</strong>
                <span className="text-sm font-semibold text-ink/75">
                  {nft.rarity} · Token #{nft.tokenId}
                </span>
                <button
                  type="button"
                  onClick={() => onStartAuction(nft)}
                  className="ugf-btn ugf-btn-dark ugf-btn-sm mt-auto"
                >
                  Start auction
                </button>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
