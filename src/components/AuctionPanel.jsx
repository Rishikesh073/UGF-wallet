import { useState, useEffect, useCallback } from "react";
import { useAccount } from "wagmi";
import { fetchAuctionBids } from "../lib/supabase.js";
import { PAYMENT_TOKEN } from "../config/tokens.js";
import { EXPLORER_URL } from "../config/networks.js";
import { useAuctionEscrow } from "../hooks/useAuctionEscrow.js";

export default function AuctionPanel({ auction, onRefresh, onLogsChange, onStepChange }) {
  const { address, isConnected } = useAccount();
  const { isBusy, placeGaslessBid, settleEscrowAuction, cancelBidNonce } = useAuctionEscrow({
    onSuccess: onRefresh,
  });

  const [bids, setBids] = useState([]);
  const [bidAmount, setBidAmount] = useState("");
  const [status, setStatus] = useState(null);
  const [timeLeft, setTimeLeft] = useState("");
  const [isExpired, setIsExpired] = useState(false);

  const loadBids = useCallback(async () => {
    if (!auction?.id) return;
    const data = await fetchAuctionBids(auction.id);
    setBids(data || []);
  }, [auction?.id]);

  useEffect(() => {
    loadBids();
    const timer = setInterval(loadBids, 4000);
    return () => clearInterval(timer);
  }, [loadBids]);

  useEffect(() => {
    if (!auction?.ends_at) return;
    const tick = () => {
      const diff = new Date(auction.ends_at).getTime() - Date.now();
      if (diff <= 0) {
        setTimeLeft("Ended");
        setIsExpired(true);
      } else {
        const m = Math.floor(diff / 60000);
        const s = Math.floor((diff % 60000) / 1000);
        setTimeLeft(`${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`);
        setIsExpired(false);
      }
    };
    tick();
    const iv = setInterval(tick, 1000);
    return () => clearInterval(iv);
  }, [auction?.ends_at]);

  if (!auction) {
    return (
      <div className="glass rounded-2xl border border-slate-800 p-8 text-center text-xs text-slate-400">
        Select an escrowed auction from the list to inspect bids or settle atomically.
      </div>
    );
  }

  const currentBid = Number(auction.current_bid || auction.start_price || 0);
  const minInc = Number(auction.min_increment || 0.05);
  const minNext = (currentBid + minInc).toFixed(2);
  const isSeller = address && auction.seller?.toLowerCase() === address.toLowerCase();

  const pushLog = (msg, type = "info", tag = "AUCTION") => {
    if (onLogsChange) {
      onLogsChange((prev) => [...prev, { msg, type, tag, time: new Date().toLocaleTimeString() }]);
    }
  };

  const handleBid = async (e) => {
    e.preventDefault();
    setStatus(null);
    if (Number(bidAmount) < Number(minNext)) {
      setStatus({ type: "error", text: `Minimum bid is $${minNext} ${PAYMENT_TOKEN.symbol}` });
      return;
    }
    try {
      if (onStepChange) onStepChange(2);
      pushLog(`Checking ${PAYMENT_TOKEN.symbol} balance & Escrow allowance + signing EIP-712 bid…`, "info", "EIP712");
      const res = await placeGaslessBid({ auction, amountUSD: bidAmount });
      if (onStepChange) onStepChange(3);
      pushLog(`Gasless EIP-712 Bid verified & stored! Nonce: ${res.nonce}`, "success", "VERIFIED");
      setStatus({ type: "success", text: `Signed & verified $${Number(bidAmount).toFixed(2)} ${PAYMENT_TOKEN.symbol} bid!` });
      setBidAmount("");
      loadBids();
    } catch (err) {
      setStatus({ type: "error", text: err?.shortMessage || err?.message || "Bid failed" });
    }
  };

  const handleSettle = async () => {
    setStatus(null);
    try {
      if (onStepChange) onStepChange(4);
      pushLog(`Executing atomic AuctionEscrow.settleAuction() on-chain…`, "info", "ESCROW");
      const hash = await settleEscrowAuction(auction);
      if (onStepChange) onStepChange(5);
      pushLog(`Settled atomically! NFT & ${PAYMENT_TOKEN.symbol} swapped in tx ${hash.slice(0, 12)}…`, "success", "SETTLED");
      setStatus({ type: "success", text: `Settled on-chain! Tx: ${hash.slice(0, 14)}…` });
    } catch (err) {
      setStatus({ type: "error", text: err?.shortMessage || err?.message || "Settlement failed" });
    }
  };

  const handleCancelNonce = async (nonce) => {
    try {
      const hash = await cancelBidNonce(nonce);
      pushLog(`Cancelled bid nonce ${nonce} on-chain (${hash.slice(0, 12)}…)`, "warn", "CANCEL");
      setStatus({ type: "success", text: `Nonce ${nonce} invalidated on-chain.` });
    } catch (err) {
      setStatus({ type: "error", text: err?.shortMessage || err?.message || "Cancel failed" });
    }
  };

  return (
    <div className="glass rounded-2xl border border-purple-500/25 p-5 space-y-4">
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <div>
          <h3 className="text-base font-bold text-white">{auction.nft_name}</h3>
          <p className="text-[11px] font-mono text-slate-400">
            Token #{auction.token_id} · Escrow ID #{auction.onchain_auction_id || "—"} · Seller {auction.seller?.slice(0, 6)}…
          </p>
        </div>
        <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase bg-purple-500/20 text-purple-300 border border-purple-500/30">
          {auction.settled ? "Settled" : isExpired ? "Ready to Settle" : `Live · ${timeLeft}`}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-3">
          <p className="text-[11px] text-slate-400">Highest Verified Bid</p>
          <p className="text-lg font-mono font-bold text-emerald-400">
            ${currentBid.toFixed(2)} {PAYMENT_TOKEN.symbol}
          </p>
        </div>
        <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-3">
          <p className="text-[11px] text-slate-400">Highest Bidder</p>
          <p className="text-sm font-mono text-slate-200 mt-1">
            {auction.current_bidder ? `${auction.current_bidder.slice(0, 8)}…${auction.current_bidder.slice(-4)}` : "No bids yet"}
          </p>
        </div>
      </div>

      {!auction.settled && (
        <form onSubmit={handleBid} className="flex gap-2">
          <input
            type="number"
            step="0.01"
            min={minNext}
            value={bidAmount}
            onChange={(e) => setBidAmount(e.target.value)}
            placeholder={`Min $${minNext} ${PAYMENT_TOKEN.symbol}`}
            className="flex-1 px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
          />
          <button
            type="submit"
            disabled={!isConnected || isBusy || isExpired}
            className="px-4 py-2.5 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white cursor-pointer disabled:opacity-40"
          >
            {isBusy ? "Signing…" : "Place Gasless Bid"}
          </button>
        </form>
      )}

      {!auction.settled && auction.winning_bid_payload && (isSeller || isExpired) && (
        <button
          onClick={handleSettle}
          disabled={isBusy}
          className="w-full py-2.5 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer disabled:opacity-40"
        >
          {isSeller && !isExpired ? "Accept Top Bid & Settle Atomically" : "Settle Auction On-Chain"}
        </button>
      )}

      {auction.settled && auction.settlement_tx_hash && (
        <div className="rounded-xl bg-emerald-950/40 border border-emerald-500/30 p-3 flex items-center justify-between text-xs">
          <span className="text-emerald-300 font-bold">✓ Settled Atomically via AuctionEscrow</span>
          <a
            href={`${EXPLORER_URL}/tx/${auction.settlement_tx_hash}`}
            target="_blank"
            rel="noreferrer"
            className="text-blue-400 hover:underline font-mono"
          >
            View Tx ↗
          </a>
        </div>
      )}

      {status && (
        <div className={`p-3 rounded-xl text-xs ${status.type === "error" ? "bg-red-950/40 text-red-300" : "bg-emerald-950/40 text-emerald-300"}`}>
          {status.text}
        </div>
      )}

      {/* Bid History */}
      <div className="space-y-2">
        <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Verified EIP-712 Bids ({bids.length})</p>
        <div className="space-y-1.5 max-h-44 overflow-y-auto">
          {bids.map((b, i) => {
            const isMine = address && b.bidder?.toLowerCase() === address.toLowerCase();
            return (
              <div key={b.id || i} className="rounded-lg bg-slate-900/60 border border-slate-800 px-3 py-2 flex items-center justify-between text-xs">
                <div>
                  <span className="font-mono text-slate-300">{b.bidder?.slice(0, 8)}…</span>
                  <span className="ml-2 text-[10px] text-emerald-400 font-semibold">EIP-712 ✓</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-white">${Number(b.amount).toFixed(2)}</span>
                  {isMine && !auction.settled && b.nonce && (
                    <button
                      onClick={() => handleCancelNonce(b.nonce)}
                      className="text-[10px] px-2 py-0.5 rounded bg-red-500/20 text-red-300 hover:bg-red-500/30 cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
