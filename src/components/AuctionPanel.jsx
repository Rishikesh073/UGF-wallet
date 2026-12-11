import { useState, useEffect, useCallback } from "react";
import { useAccount } from "wagmi";
import { fetchAuctionBids } from "../lib/supabase.js";
import { PAYMENT_TOKEN } from "../config/tokens.js";
import { PAYMENT_TOKEN_ADDRESS } from "../config/contracts.js";
import { EXPLORER_URL } from "../config/networks.js";
import { useAuctionEscrow } from "../hooks/useAuctionEscrow.js";

export default function AuctionPanel({ auction, onRefresh, onLogsChange, onStepChange, actionState, onActionChange, onRecordTx }) {
  const { address, isConnected } = useAccount();
  const { isBusy, placeGaslessBid, settleEscrowAuction, cancelBidNonce } = useAuctionEscrow({
    onSuccess: onRefresh,
  });

  const [bids, setBids] = useState([]);
  const [bidAmount, setBidAmount] = useState("");
  const [status, setStatus] = useState(null);
  const [timeLeft, setTimeLeft] = useState("00:00");
  const [isExpired, setIsExpired] = useState(false);

  const loadBids = useCallback(async () => {
    if (!auction?.id) return;
    const data = await fetchAuctionBids(auction);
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
        setTimeLeft("00:00");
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
      <div className="ugf-panel text-center py-10 text-ink/70">
        Select an escrowed auction above to inspect bids or settle atomically.
      </div>
    );
  }

  const currentBid = Number(auction.current_bid || auction.start_price || 0);
  const minInc = Number(auction.min_increment || 0.05);
  const minNext = (currentBid + minInc).toFixed(2);
  const isSeller = address && auction.seller?.toLowerCase() === address.toLowerCase();
  const winningBid = bids[0] || null;
  const payloadForBid = (bid) =>
    bid && {
      bid: {
        auctionId: String(auction.onchain_auction_id || 1),
        bidder: bid.bidder,
        paymentToken: auction.payment_token || PAYMENT_TOKEN_ADDRESS,
        amount: String(bid.amount_raw),
        nonce: String(bid.nonce),
        deadline: String(bid.deadline),
      },
      signature: bid.signature,
    };
  const winningPayload = auction.winning_bid_payload || payloadForBid(winningBid);

  const pushLog = (msg, type = "info", tag = "AUCTION") => {
    const entry = { msg, type, tag, time: new Date().toLocaleTimeString() };
    onActionChange?.((current) => ({
      ...current,
      logs: [...(current.logs || []), entry],
    }));
    if (onLogsChange) {
      onLogsChange((prev) => [...prev, entry]);
    }
  };

  const setActionStep = (nextStep) => {
    onActionChange?.((current) => ({ ...current, step: nextStep }));
    onStepChange?.(nextStep);
  };

  const handleBid = async (e) => {
    e.preventDefault();
    setStatus(null);
    if (Number(bidAmount) < Number(minNext)) {
      setStatus({ type: "error", text: `Enter at least ${minNext} ${PAYMENT_TOKEN.symbol}.` });
      return;
    }
    try {
      setActionStep(2);
      pushLog(`Checking ${PAYMENT_TOKEN.symbol} balance & Escrow allowance + signing EIP-712 bid…`, "info", "EIP712");
      const res = await placeGaslessBid({ auction, amountUSD: bidAmount });
      pushLog(`EIP-712 bid verified & stored! Nonce: ${res.nonce}`, "success", "VERIFIED");
      setActionStep(5);
      setStatus({
        type: "success",
        text: `Signed & verified ${Number(bidAmount).toFixed(2)} ${PAYMENT_TOKEN.symbol} bid.`,
      });
      setBidAmount("");
      loadBids();
      if (onRefresh) onRefresh();
    } catch (err) {
      setStatus({ type: "error", text: err?.shortMessage || err?.message || "Bid failed" });
    }
  };

  const handleSettle = async (bidToSettle = winningBid) => {
    setStatus(null);
    if (!isSeller) {
      setStatus({ type: "error", text: "Only the auction owner can settle this bid." });
      return;
    }
    if (isExpired) {
      setStatus({ type: "error", text: "This auction has expired and cannot be settled." });
      return;
    }
    try {
      setActionStep(4);
      pushLog("Executing atomic AuctionEscrow.settleAuction() on-chain…", "info", "ESCROW");
      const payload = bidToSettle ? payloadForBid(bidToSettle) : winningPayload;
      const hash = await settleEscrowAuction({ ...auction, winning_bid_payload: payload });
      onRecordTx?.(`Settled ${auction.nft_name}`, hash);
      setActionStep(5);
      pushLog(`Settled atomically! Tx: ${hash.slice(0, 12)}…`, "success", "SETTLED");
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
    <div className="flex flex-wrap gap-7 items-start">
      {/* Left: Dark Ink Countdown & Settlement Box */}
      <div className="ugf-auction-box rise flex-1 basis-[340px] space-y-4">
        <span className="text-sm font-bold uppercase tracking-wider text-aqua">
          {auction.settled ? "Settled" : isExpired ? "Ready to settle" : "Closes in"}
        </span>
        <div className="ugf-time">{auction.settled ? "DONE" : timeLeft}</div>
        <p className="text-white/85 m-0">
          Top bid:{" "}
          <strong className="text-yellow">
            {currentBid.toFixed(2)} {PAYMENT_TOKEN.symbol}
          </strong>
          {auction.current_bidder && (
            <span className="block text-sm font-mono text-white/70 mt-1">
              Leader: {auction.current_bidder.slice(0, 8)}…{auction.current_bidder.slice(-4)}
            </span>
          )}
        </p>
        <p className="text-sm text-white/75 m-0">A bid in the last 2 minutes extends the clock.</p>

        {!auction.settled && winningPayload && isSeller && !isExpired && (
          <button type="button" onClick={() => handleSettle(winningBid)} disabled={isBusy} className="ugf-btn mt-2">
            {isBusy ? "Settling…" : "Settle the highest bid"}
          </button>
        )}

        {!auction.settled && winningPayload && isExpired && (
          <p className="rounded-2xl bg-pink p-3 text-sm font-semibold m-0">
            This auction has expired. The bid remains visible, but it cannot be settled.
          </p>
        )}

        {auction.settled && auction.settlement_tx_hash && (
          <a
            href={`${EXPLORER_URL}/tx/${auction.settlement_tx_hash}`}
            target="_blank"
            rel="noreferrer"
            className="ugf-btn ugf-btn-sm inline-flex mt-2"
          >
            View settlement tx ↗
          </a>
        )}
      </div>

      {/* Right: White Bids Panel */}
      <div className="ugf-panel rise flex-1 basis-[360px] space-y-4">
        <h3 className="text-[28px] font-extrabold m-0">Bids</h3>
        {actionState?.logs?.length > 0 && (
          <div className="rounded-2xl bg-surface-input p-3 text-xs font-mono">
            <div className="font-extrabold uppercase tracking-wider text-ink/60">This auction activity</div>
            <div className="mt-1">{actionState.logs[actionState.logs.length - 1].msg}</div>
          </div>
        )}

        {bids.length === 0 ? (
          <p className="text-sm text-ink/65 m-0 py-2">
            No verified bids yet. Minimum opening bid is {minNext} {PAYMENT_TOKEN.symbol}.
          </p>
        ) : (
          <div>
            {bids.map((b, i) => {
              const isMine = address && b.bidder?.toLowerCase() === address.toLowerCase();
              return (
                <div key={b.id || i} className="ugf-row">
                  <span className="font-mono text-sm">
                    {isMine ? "You" : `${b.bidder?.slice(0, 6)}…${b.bidder?.slice(-4)}`}
                  </span>
                  <div className="flex items-center gap-3">
                    <b>{Number(b.amount).toFixed(2)}</b>
                    {isSeller && !auction.settled && b.signature && (
                      <button
                        type="button"
                        onClick={() => handleSettle(b)}
                        disabled={isBusy}
                        className="ugf-btn ugf-btn-outline ugf-btn-sm"
                      >
                        Settle this bid
                      </button>
                    )}
                    {isMine && !auction.settled && b.nonce && (
                      <button
                        type="button"
                        onClick={() => handleCancelNonce(b.nonce)}
                        className="ugf-btn ugf-btn-outline ugf-btn-sm"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {!auction.settled && (
          <form onSubmit={handleBid} className="space-y-3 pt-2">
            <label className="block text-sm font-semibold">
              Your bid ({PAYMENT_TOKEN.symbol})
              <input
                type="number"
                step="0.01"
                min={minNext}
                value={bidAmount}
                onChange={(e) => setBidAmount(e.target.value)}
                placeholder={`Min ${minNext}`}
                className="mt-1"
              />
            </label>
            <button type="submit" disabled={!isConnected || isSeller || isBusy || isExpired} className="ugf-btn">
              {!isConnected
                ? "Connect wallet to bid"
                : isSeller
                ? "Seller cannot bid"
                : isBusy
                ? "Signing…"
                : "Sign bid"}
            </button>
          </form>
        )}

        {status && (
          <p
            role="status"
            className={`rounded-2xl p-3 text-sm font-semibold m-0 ${
              status.type === "error" ? "bg-pink" : "bg-aqua"
            }`}
          >
            {status.text}
          </p>
        )}
      </div>
    </div>
  );
}
