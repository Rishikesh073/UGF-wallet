import { useState, useEffect, useCallback } from "react";
import { useAccount, usePublicClient } from "wagmi";
import { formatUnits, isAddress } from "viem";
import {
  supabase,
  fetchAuctions,
  fetchUserProfiles,
  fetchMyBidAuctionIds,
  fetchReceivedBidAuctionIds,
} from "../lib/supabase.js";
import { AUCTION_ESCROW_ADDRESS, AUCTION_ESCROW_ABI } from "../config/contracts.js";
import { ACTIVE_CHAIN_ID } from "../config/networks.js";
import { PAYMENT_TOKEN } from "../config/tokens.js";
import { useAuctionEscrow } from "../hooks/useAuctionEscrow.js";
import AuctionPanel from "../components/AuctionPanel.jsx";

export default function AuctionMarket({
  draftToken,
  focusAuctionId,
  onClearDraftToken,
  onNavigate,
  onStepChange,
  onLogsChange,
  focusFilter,
  auctionActivities,
  onAuctionActivityChange,
  onRecordTx,
}) {
  const { address, isConnected } = useAccount();
  const publicClient = usePublicClient({ chainId: ACTIVE_CHAIN_ID });
  const myWallet = address?.toLowerCase() || null;

  const [auctions, setAuctions] = useState([]);
  const [sellerNames, setSellerNames] = useState({});
  const [myBidAuctionIds, setMyBidAuctionIds] = useState(new Set());
  const [receivedBidAuctionIds, setReceivedBidAuctionIds] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState(focusAuctionId || null);
  const [filter, setFilter] = useState("community");
  const [badgeFilter, setBadgeFilter] = useState("all");

  // Create-auction form state
  const [showCreateForm, setShowCreateForm] = useState(Boolean(draftToken));
  const [tokenIdInput, setTokenIdInput] = useState(draftToken?.tokenId || "");
  const [nftNameInput, setNftNameInput] = useState(draftToken?.name || "");
  const [reservePrice, setReservePrice] = useState("1.00");
  const [minIncrement, setMinIncrement] = useState("0.05");
  const [durationMinutes, setDurationMinutes] = useState("30");
  const [createError, setCreateError] = useState(null);

  useEffect(() => {
    if (draftToken) {
      setShowCreateForm(true);
      setTokenIdInput(draftToken.tokenId || "");
      setNftNameInput(draftToken.name || `UGF Badge #${draftToken.tokenId}`);
    }
  }, [draftToken]);

  useEffect(() => {
    if (!myWallet) {
      setFilter("community");
      setSelectedId(null);
      setMyBidAuctionIds(new Set());
      setReceivedBidAuctionIds(new Set());
    }
  }, [myWallet]);

  useEffect(() => {
    if (focusAuctionId) {
      setSelectedId(focusAuctionId);
      setFilter(focusFilter || "community");
    }
  }, [focusAuctionId, focusFilter]);

  // On-chain fallback if Supabase has no rows yet
  const loadOnchainFallback = useCallback(async () => {
    if (!publicClient || !isAddress(AUCTION_ESCROW_ADDRESS)) return [];
    try {
      const nextId = await publicClient.readContract({
        address: AUCTION_ESCROW_ADDRESS,
        abi: AUCTION_ESCROW_ABI,
        functionName: "nextAuctionId",
      });
      const total = Math.min(20, Math.max(0, Number(nextId) - 1));
      const items = [];
      for (let i = total; i >= 1; i--) {
        const a = await publicClient.readContract({
          address: AUCTION_ESCROW_ADDRESS,
          abi: AUCTION_ESCROW_ABI,
          functionName: "auctions",
          args: [BigInt(i)],
        });
        if (!a || a[8]) continue; // skip cancelled
        const reserveNum = Number(formatUnits(a[4], PAYMENT_TOKEN.decimals));
        const minIncNum = Number(formatUnits(a[5], PAYMENT_TOKEN.decimals));
        items.push({
          id: `onchain-${i}`,
          onchain_auction_id: String(i),
          seller: String(a[0]).toLowerCase(),
          nft_contract: String(a[1]).toLowerCase(),
          token_id: String(a[2]),
          nft_name: `UGF Badge #${a[2]}`,
          payment_token: String(a[3]).toLowerCase(),
          start_price: reserveNum,
          min_increment: minIncNum,
          current_bid: reserveNum,
          current_bidder: null,
          ends_at: new Date(Number(a[6]) * 1000).toISOString(),
          settled: Boolean(a[7]),
        });
      }
      return items;
    } catch {
      return [];
    }
  }, [publicClient]);

  const load = useCallback(async () => {
    try {
      const indexed = (await fetchAuctions()) || [];
      const onchain = await loadOnchainFallback();
      const indexedIds = new Set(indexed.map((auction) => String(auction.onchain_auction_id)));
      const data = [
        ...indexed,
        ...onchain.filter((auction) => !indexedIds.has(String(auction.onchain_auction_id))),
      ];
      if (data.length === 0) {
        setAuctions([]);
      } else {
        setAuctions(data);
      }

      const sellers = data.map((a) => a.seller);
      const [profiles, bidSet, receivedSet] = await Promise.all([
        fetchUserProfiles(sellers),
        myWallet ? fetchMyBidAuctionIds(myWallet, data) : Promise.resolve(new Set()),
        myWallet ? fetchReceivedBidAuctionIds(myWallet, data) : Promise.resolve(new Set()),
      ]);
      setSellerNames(profiles);
      setMyBidAuctionIds(bidSet);
      setReceivedBidAuctionIds(receivedSet);

      if (!selectedId && data.length) {
        const live = data.find((a) => !a.settled) || data[0];
        setSelectedId(live.id);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedId, myWallet, loadOnchainFallback]);

  const { createEscrowAuction, isBusy } = useAuctionEscrow({
    onSuccess: () => {
      setShowCreateForm(false);
      if (onClearDraftToken) onClearDraftToken();
      load();
    },
  });

  useEffect(() => {
    load();
    const iv = setInterval(load, 8000);
    return () => clearInterval(iv);
  }, [load]);

  // Supabase Realtime sync for live community auctions
  useEffect(() => {
    if (!supabase) return;
    const channel = supabase
      .channel("ugf-auctions-sync")
      .on("postgres_changes", { event: "*", schema: "public", table: "auctions" }, () => {
        load();
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [load]);

  const handleCreateAuction = async (e) => {
    e.preventDefault();
    setCreateError(null);
    if (!tokenIdInput.trim()) {
      setCreateError("Enter a Token ID or select one from My NFTs.");
      return;
    }
    try {
      if (onStepChange) onStepChange(1);
      await createEscrowAuction({
        tokenId: tokenIdInput.trim(),
        nftName: nftNameInput.trim() || `UGF Badge #${tokenIdInput.trim()}`,
        reserveUSD: reservePrice,
        minIncrementUSD: Number(minIncrement),
        durationMinutes: Number(durationMinutes),
      });
      if (onStepChange) onStepChange(5);
    } catch (err) {
      setCreateError(err?.shortMessage || err?.message || "Failed to create escrow auction");
    }
  };

  const filtered = auctions.filter((a) => {
    const inferredBadge = a.badge_type ||
      (["hacker", "builder", "pioneer", "legend"].find((type) =>
        String(a.nft_name || "").toLowerCase().includes(type)
      ) || "other");
    const badgeMatches = badgeFilter === "all" || inferredBadge === badgeFilter;
    if (filter === "community") return !a.settled && badgeMatches;
    if (filter === "mine") return myWallet && a.seller?.toLowerCase() === myWallet;
    if (filter === "bids") return myWallet && myBidAuctionIds.has(a.id);
    if (filter === "received") return myWallet && receivedBidAuctionIds.has(String(a.id));
    if (filter === "settled") return a.settled;
    return true;
  });

  const selectedAuction = filtered.find((a) => a.id === selectedId) || filtered[0] || null;
  const identityStats = [
    ["Active bids", auctions.filter((a) => myWallet && myBidAuctionIds.has(String(a.id)) && !a.settled).length],
    ["Received bids", receivedBidAuctionIds.size],
    ["Outbid", auctions.filter((a) => myWallet && myBidAuctionIds.has(String(a.id)) && a.current_bidder && a.current_bidder.toLowerCase() !== myWallet && !a.settled).length],
    ["Settled", auctions.filter((a) => myWallet && a.seller?.toLowerCase() === myWallet && a.settled).length],
  ];

  const formatSeller = (seller) => {
    if (!seller) return "Unknown";
    const lower = seller.toLowerCase();
    if (myWallet && lower === myWallet) return "You";
    if (sellerNames[lower]) return `@${sellerNames[lower]}`;
    return `${seller.slice(0, 6)}…${seller.slice(-4)}`;
  };

  return (
    <section className="space-y-7">
      <div className="rise flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-[clamp(34px,5vw,56px)] font-extrabold leading-none tracking-[-0.02em] m-0">
            Auctions
            <small className="block text-lg font-normal tracking-normal mt-2.5 text-ink/75">
              {selectedAuction
                ? `${selectedAuction.nft_name} · Seller ${formatSeller(selectedAuction.seller)} · Escrow #${selectedAuction.onchain_auction_id || "—"}`
                : "Browse live community auctions and bid with USDC—no NFT ownership required."}
            </small>
          </h2>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="ugf-btn ugf-btn-sm"
          >
            {showCreateForm ? "Close form" : "Create auction"}
          </button>
          <button
            type="button"
            onClick={() => onNavigate("my-nfts")}
            className="ugf-btn ugf-btn-outline ugf-btn-sm"
          >
            Pick from My NFTs
          </button>
        </div>
      </div>

      {/* Create-Auction Form */}
      {showCreateForm && (
        <form onSubmit={handleCreateAuction} className="ugf-panel space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-[24px] font-extrabold m-0">
              {draftToken ? `List ${draftToken.name} in Escrow` : "Create Escrow Auction"}
            </h3>
            {draftToken && (
              <button
                type="button"
                onClick={() => {
                  if (onClearDraftToken) onClearDraftToken();
                  setTokenIdInput("");
                  setNftNameInput("");
                }}
                className="ugf-btn ugf-btn-outline ugf-btn-sm"
              >
                Clear token
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="text-sm font-semibold block">
              Token ID
              <input
                type="number"
                min="1"
                value={tokenIdInput}
                onChange={(e) => setTokenIdInput(e.target.value)}
                placeholder="e.g. 1"
                className="mt-1"
              />
            </label>
            <label className="text-sm font-semibold block">
              Reserve Price ({PAYMENT_TOKEN.symbol})
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={reservePrice}
                onChange={(e) => setReservePrice(e.target.value)}
                className="mt-1"
              />
            </label>
            <label className="text-sm font-semibold block">
              Min Increment ({PAYMENT_TOKEN.symbol})
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={minIncrement}
                onChange={(e) => setMinIncrement(e.target.value)}
                className="mt-1"
              />
            </label>
            <label className="text-sm font-semibold block">
              Duration (minutes)
              <input
                type="number"
                min="1"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                className="mt-1"
              />
            </label>
          </div>

          {createError && (
            <div role="alert" className="rounded-2xl bg-pink p-3 text-sm font-semibold">
              {createError}
            </div>
          )}

          <button
            type="submit"
            disabled={!isConnected || isBusy}
            className="ugf-btn ugf-btn-dark"
          >
            {!isConnected
              ? "Connect wallet to list"
              : isBusy
              ? "Approving & locking NFT in escrow…"
              : "Approve & Start Escrow Auction"}
          </button>
        </form>
      )}

      {/* Customer-Wise Segregation Tabs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {identityStats.map(([label, count]) => (
          <div key={label} className="ugf-panel py-3">
            <div className="text-xs uppercase tracking-wider text-ink/60 font-extrabold">{label}</div>
            <div className="text-2xl font-extrabold mt-1">{count}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: "community", label: "Community Live" },
          { id: "mine", label: "My Listings" },
          { id: "bids", label: "My Bids" },
          { id: "received", label: "Received Bids" },
          { id: "settled", label: "Settled" },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`ugf-btn ugf-btn-sm ${
              filter === tab.id ? "ugf-btn-dark" : "ugf-btn-outline"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filter === "community" && (
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-sm font-semibold" htmlFor="badge-filter">Filter by badge</label>
          <select id="badge-filter" value={badgeFilter} onChange={(e) => setBadgeFilter(e.target.value)} className="max-w-xs">
            <option value="all">All badge types</option>
            <option value="hacker">Hacker Pass</option>
            <option value="builder">Builder Badge</option>
            <option value="pioneer">Pioneer Token</option>
            <option value="legend">Legend Edition</option>
          </select>
        </div>
      )}

      {loading && auctions.length === 0 ? (
        <div className="ugf-panel text-center py-10 text-ink/70">Loading auctions…</div>
      ) : filtered.length === 0 ? (
        <div className="ugf-panel text-center py-10 space-y-3">
          <p className="text-base text-ink/75 m-0">
            {filter === "mine"
              ? "You haven’t listed any NFTs for auction yet."
              : filter === "bids"
              ? "You haven’t placed any bids yet."
              : filter === "received"
              ? "No verified bids have been received on your auctions yet."
              : "No auctions in this view yet."}
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-3">
            {filtered.map((a) => {
              const selected = selectedAuction?.id === a.id;
              const isLeading =
                myWallet && a.current_bidder?.toLowerCase() === myWallet;
              const wasOutbid =
                myWallet && myBidAuctionIds.has(a.id) && !isLeading && !a.settled;

              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setSelectedId(a.id)}
                  className={`rounded-2xl px-4 py-3 text-left transition cursor-pointer border-2 ${
                    selected
                      ? "bg-yellow border-ink font-extrabold"
                      : "bg-white border-ink/15 hover:border-ink/40"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-extrabold">{a.nft_name}</span>
                    {isLeading && (
                      <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-aqua text-ink">
                        Leading
                      </span>
                    )}
                    {wasOutbid && (
                      <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-pink text-ink">
                        Outbid
                      </span>
                    )}
                  </div>
                  <div className="text-xs font-mono text-ink/75 mt-1">
                    By {formatSeller(a.seller)} · {Number(a.current_bid || a.start_price).toFixed(2)}{" "}
                    {PAYMENT_TOKEN.symbol} · {a.settled ? "Settled" : "Live"}
                  </div>
                </button>
              );
            })}
          </div>

          <AuctionPanel
            auction={selectedAuction}
            onRefresh={load}
            onLogsChange={onLogsChange}
            onStepChange={onStepChange}
            actionState={auctionActivities?.[selectedAuction.id]}
            onActionChange={(next) => onAuctionActivityChange?.(selectedAuction.id, next)}
            onRecordTx={onRecordTx}
          />
        </>
      )}
    </section>
  );
}
