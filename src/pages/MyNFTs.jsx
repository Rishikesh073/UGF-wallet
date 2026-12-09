import { useState, useEffect, useCallback } from "react";
import { useAccount, usePublicClient } from "wagmi";
import { isAddress } from "viem";
import { BADGE_NFT_ADDRESS, BADGE_NFT_V2_ABI } from "../config/contracts.js";
import { useAuctionEscrow } from "../hooks/useAuctionEscrow.js";

export default function MyNFTs({ onNavigate }) {
  const { address, isConnected } = useAccount();
  const publicClient = usePublicClient();
  const { createEscrowAuction, isBusy } = useAuctionEscrow({
    onSuccess: () => {
      loadNFTs();
      onNavigate("auction");
    },
  });

  const [nfts, setNfts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedNft, setSelectedNft] = useState(null);
  const [reservePrice, setReservePrice] = useState("1.00");
  const [durationMins, setDurationMins] = useState("30");
  const [error, setError] = useState(null);

  const loadNFTs = useCallback(async () => {
    if (!address || !publicClient || !isAddress(BADGE_NFT_ADDRESS)) {
      setNfts([]);
      return;
    }
    setLoading(true);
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
          }
        } catch {
          // keep fallback name
        }
        items.push({ tokenId: tokenId.toString(), name });
      }
      setNfts(items);
    } catch (err) {
      console.error("Failed loading NFTs:", err);
    } finally {
      setLoading(false);
    }
  }, [address, publicClient]);

  useEffect(() => {
    loadNFTs();
  }, [loadNFTs]);

  const handleList = async (e) => {
    e.preventDefault();
    if (!selectedNft) return;
    setError(null);
    try {
      await createEscrowAuction({
        tokenId: selectedNft.tokenId,
        nftName: selectedNft.name,
        reserveUSD: reservePrice,
        durationMinutes: Number(durationMins),
      });
      setSelectedNft(null);
    } catch (err) {
      setError(err?.shortMessage || err?.message || "Failed to list in escrow");
    }
  };

  if (!isConnected) {
    return (
      <div className="glass rounded-2xl border border-slate-800 p-8 text-center text-xs text-slate-400">
        Connect your wallet to inspect owned BadgeNFTv2 tokens and list them in AuctionEscrow.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-white">My Minted NFTs</h2>
          <p className="text-xs text-slate-400">Lock any owned NFT into AuctionEscrow for trustless gasless bidding.</p>
        </div>
        <button onClick={loadNFTs} className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-800 text-slate-200 border border-slate-700 cursor-pointer">
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      {nfts.length === 0 ? (
        <div className="glass rounded-2xl border border-slate-800 p-8 text-center space-y-3">
          <p className="text-xs text-slate-400">No BadgeNFTv2 assets found in your wallet yet.</p>
          <button onClick={() => onNavigate("mint")} className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-500 text-slate-950 cursor-pointer">
            Mint Your First Badge →
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {nfts.map((nft) => (
            <div key={nft.tokenId} className="glass rounded-2xl border border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-white">{nft.name}</span>
                <span className="text-xs font-mono text-emerald-400">#{nft.tokenId}</span>
              </div>
              <button
                onClick={() => setSelectedNft(nft)}
                className="w-full py-2 rounded-xl text-xs font-bold bg-purple-600/25 hover:bg-purple-600/40 text-purple-300 border border-purple-500/40 cursor-pointer"
              >
                Sell in Escrow Auction
              </button>
            </div>
          ))}
        </div>
      )}

      {selectedNft && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <form onSubmit={handleList} className="glass rounded-2xl border border-purple-500/40 max-w-sm w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">List {selectedNft.name}</h3>
              <button type="button" onClick={() => setSelectedNft(null)} className="text-slate-400 text-xs cursor-pointer">✕</button>
            </div>
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">Reserve Price (USD / USDC)</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={reservePrice}
                onChange={(e) => setReservePrice(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">Duration (minutes)</label>
              <input
                type="number"
                min="1"
                value={durationMins}
                onChange={(e) => setDurationMins(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
              />
            </div>
            {error && <p className="text-xs text-red-300">{error}</p>}
            <button
              type="submit"
              disabled={isBusy}
              className="w-full py-2.5 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white cursor-pointer disabled:opacity-40"
            >
              {isBusy ? "Approving & Locking in Escrow…" : "Lock NFT & Start Auction"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
