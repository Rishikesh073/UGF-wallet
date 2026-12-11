import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = supabaseUrl && supabaseAnonKey ? createClient(supabaseUrl, supabaseAnonKey) : null;

const LOCAL_AUCTIONS_KEY = "ugfv2_local_auctions";

function getLocalAuctions() {
  try {
    const raw = localStorage.getItem(LOCAL_AUCTIONS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveLocalAuctions(list) {
  try {
    localStorage.setItem(LOCAL_AUCTIONS_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota errors
  }
}

export async function fetchAuctions() {
  const local = getLocalAuctions();
  try {
    const response = await fetch("/api/auctions/bids?mode=all");
    if (response.ok) {
      const { auctions } = await response.json();
      const serverIds = new Set((auctions || []).map((auction) => auction.onchain_auction_id));
      return [...(auctions || []), ...local.filter((auction) => !serverIds.has(auction.onchain_auction_id))];
    }
  } catch {
    // Fall through to the browser Supabase/local fallback.
  }
  if (supabase) {
    const { data, error } = await supabase.from("auctions").select("*").order("created_at", { ascending: false });
    if (!error && data) {
      const serverIds = new Set(data.map((auction) => auction.onchain_auction_id));
      return [...data, ...local.filter((auction) => !serverIds.has(auction.onchain_auction_id))];
    }
  }
  return local;
}

export async function fetchAuctionBids(auctionOrId) {
  const auctionId = typeof auctionOrId === "object" ? auctionOrId?.id : auctionOrId;
  const onchainId = typeof auctionOrId === "object" ? auctionOrId?.onchain_auction_id : null;
  try {
    const query = onchainId && String(auctionId).startsWith("onchain-")
      ? `onchainAuctionId=${encodeURIComponent(onchainId)}`
      : `auctionId=${encodeURIComponent(auctionId)}`;
    const response = await fetch(`/api/auctions/bids?${query}`);
    if (response.ok) {
      const { bids } = await response.json();
      return bids || [];
    }
  } catch {
    // Fall through to the browser Supabase/local fallback.
  }
  if (supabase) {
    let serverAuctionId = auctionId;
    if (onchainId && String(auctionId).startsWith("onchain-")) {
      const { data: serverAuction } = await supabase
        .from("auctions")
        .select("id")
        .eq("onchain_auction_id", String(onchainId))
        .maybeSingle();
      serverAuctionId = serverAuction?.id || serverAuctionId;
    }
    const { data, error } = await supabase
      .from("bids")
      .select("*")
      .eq("auction_id", serverAuctionId)
      .order("amount", { ascending: false });
    if (!error && data) return data;
  }
  const auctions = getLocalAuctions();
  return auctions.find((a) => a.id === auctionId || String(a.onchain_auction_id) === String(onchainId))?.bids || [];
}

export async function saveLocalAuctionFallback(auction) {
  const list = getLocalAuctions();
  const next = [{ ...auction, bids: [] }, ...list.filter((a) => a.id !== auction.id)];
  saveLocalAuctions(next);
  return next[0];
}

export async function saveLocalBidFallback(auctionId, bidEntry) {
  const list = getLocalAuctions();
  const next = list.map((a) => {
    if (a.id !== auctionId) return a;
    const bids = [bidEntry, ...(a.bids || [])].sort((x, y) => y.amount - x.amount);
    return {
      ...a,
      current_bid: bidEntry.amount,
      current_bidder: bidEntry.bidder,
      winning_bid_payload: { bid: bidEntry.rawBid, signature: bidEntry.signature },
      bids,
    };
  });
  saveLocalAuctions(next);
}

export async function markLocalAuctionSettled(auctionId, txHash) {
  const list = getLocalAuctions();
  saveLocalAuctions(list.map((a) => (a.id === auctionId ? { ...a, settled: true, settlement_tx_hash: txHash } : a)));
}

export async function fetchUserProfiles(wallets = []) {
  if (!supabase || !wallets.length) return {};
  const unique = [...new Set(wallets.filter(Boolean).map((w) => w.toLowerCase()))];
  if (!unique.length) return {};
  const { data } = await supabase.from("users").select("wallet_address, display_name").in("wallet_address", unique);
  const map = {};
  for (const row of data || []) {
    if (row.display_name) map[row.wallet_address.toLowerCase()] = row.display_name;
  }
  return map;
}

export async function fetchMyBidAuctionIds(wallet, auctions = []) {
  if (!wallet) return new Set();
  const bidder = wallet.toLowerCase();
  const ids = new Set();

  try {
    const response = await fetch(`/api/auctions/bids?wallet=${encodeURIComponent(wallet)}&mode=placed`);
    if (response.ok) {
      const result = await response.json();
      for (const id of result.auctionIds || []) ids.add(String(id));
      for (const id of result.onchainAuctionIds || []) ids.add(String(id));
      for (const auction of auctions) {
        if (ids.has(String(auction.onchain_auction_id))) ids.add(String(auction.id));
      }
      return ids;
    }
  } catch {
    // Fall through to the browser Supabase/local fallback.
  }

  if (supabase) {
    const { data } = await supabase.from("bids").select("auction_id").eq("bidder", bidder);
    const bidAuctionIds = [...new Set((data || []).map((bid) => String(bid.auction_id)))];
    let serverAuctions = [];
    if (bidAuctionIds.length) {
      const { data: rows } = await supabase
        .from("auctions")
        .select("id, onchain_auction_id")
        .in("id", bidAuctionIds);
      serverAuctions = rows || [];
    }
    for (const bid of data || []) {
      ids.add(String(bid.auction_id));
      const serverAuction = serverAuctions.find((a) => String(a.id) === String(bid.auction_id));
      const match = auctions.find(
        (a) =>
          String(a.id) === String(bid.auction_id) ||
          String(a.onchain_auction_id) === String(serverAuction?.onchain_auction_id)
      );
      if (serverAuction?.onchain_auction_id != null) ids.add(String(serverAuction.onchain_auction_id));
      if (match) {
        ids.add(String(match.id));
        if (match.onchain_auction_id != null) ids.add(String(match.onchain_auction_id));
      }
    }
  }

  for (const auction of getLocalAuctions()) {
    if ((auction.bids || []).some((bid) => bid.bidder?.toLowerCase() === bidder)) {
      ids.add(String(auction.id));
      if (auction.onchain_auction_id != null) ids.add(String(auction.onchain_auction_id));
    }
  }
  return ids;
}

export async function fetchReceivedBidAuctionIds(wallet, auctions = []) {
  if (!wallet) return new Set();
  const seller = wallet.toLowerCase();
  const ids = new Set();
  try {
    const response = await fetch(`/api/auctions/bids?wallet=${encodeURIComponent(wallet)}&mode=received`);
    if (response.ok) {
      const result = await response.json();
      for (const id of [...(result.auctionIds || []), ...(result.onchainAuctionIds || [])]) ids.add(String(id));
      for (const auction of auctions) {
        if (ids.has(String(auction.onchain_auction_id))) ids.add(String(auction.id));
      }
      return ids;
    }
  } catch {
    // Fall through to the browser Supabase/local fallback.
  }
  if (supabase) {
    const { data: sellerAuctions } = await supabase
      .from("auctions")
      .select("id, onchain_auction_id")
      .eq("seller", seller);
    const auctionIds = (sellerAuctions || []).map((a) => a.id);
    if (auctionIds.length) {
      const { data: bids } = await supabase.from("bids").select("auction_id").in("auction_id", auctionIds);
      for (const bid of bids || []) {
        ids.add(String(bid.auction_id));
        const serverAuction = sellerAuctions.find((a) => String(a.id) === String(bid.auction_id));
        if (serverAuction?.onchain_auction_id != null) ids.add(String(serverAuction.onchain_auction_id));
        const displayed = auctions.find(
          (a) =>
            String(a.id) === String(bid.auction_id) ||
            String(a.onchain_auction_id) === String(serverAuction?.onchain_auction_id)
        );
        if (displayed) ids.add(String(displayed.id));
      }
    }
  }
  for (const auction of getLocalAuctions()) {
    if (auction.seller?.toLowerCase() === seller && (auction.bids || []).length) {
      ids.add(String(auction.id));
      if (auction.onchain_auction_id != null) ids.add(String(auction.onchain_auction_id));
    }
  }
  return ids;
}
