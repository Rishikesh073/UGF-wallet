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
  if (supabase) {
    const { data, error } = await supabase.from("auctions").select("*").order("created_at", { ascending: false });
    if (!error && data) {
      const serverIds = new Set(data.map((auction) => auction.onchain_auction_id));
      return [...data, ...local.filter((auction) => !serverIds.has(auction.onchain_auction_id))];
    }
  }
  return local;
}

export async function fetchAuctionBids(auctionId) {
  if (supabase) {
    const { data, error } = await supabase
      .from("bids")
      .select("*")
      .eq("auction_id", auctionId)
      .order("amount", { ascending: false });
    if (!error && data) return data;
  }
  const auctions = getLocalAuctions();
  return auctions.find((a) => a.id === auctionId)?.bids || [];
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

export async function fetchMyBidAuctionIds(wallet) {
  if (!supabase || !wallet) return new Set();
  const { data } = await supabase.from("bids").select("auction_id").eq("bidder", wallet.toLowerCase());
  return new Set((data || []).map((b) => b.auction_id));
}
