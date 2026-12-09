import { useState, useEffect, useCallback } from "react";
import { fetchAuctions } from "../lib/supabase.js";
import AuctionPanel from "../components/AuctionPanel.jsx";

export default function AuctionMarket({ onNavigate, onStepChange, onLogsChange }) {
  const [auctions, setAuctions] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [filter, setFilter] = useState("active");

  const load = useCallback(async () => {
    const data = await fetchAuctions();
    setAuctions(data || []);
    if (!selectedId && data?.length) {
      const live = data.find((a) => !a.settled) || data[0];
      setSelectedId(live.id);
    }
  }, [selectedId]);

  useEffect(() => {
    load();
    const iv = setInterval(load, 5000);
    return () => clearInterval(iv);
  }, [load]);

  const filtered = auctions.filter((a) => {
    if (filter === "active") return !a.settled;
    if (filter === "settled") return a.settled;
    return true;
  });

  const selectedAuction = auctions.find((a) => a.id === selectedId) || filtered[0] || null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white">Atomic Escrow Auction Market</h2>
          <p className="text-xs text-slate-400">
            Off-chain EIP-712 bids verified against on-chain balances &amp; allowances · Atomic NFT ↔ Token settlement.
          </p>
        </div>
        <button
          onClick={() => onNavigate("my-nfts")}
          className="px-3 py-1.5 rounded-xl text-xs font-bold bg-purple-600/20 hover:bg-purple-600/35 text-purple-300 border border-purple-500/35 cursor-pointer"
        >
          + Sell My NFT
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 space-y-3">
          <div className="flex gap-1 bg-slate-900/70 p-1 rounded-xl border border-slate-800">
            {["active", "all", "settled"].map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`flex-1 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                  filter === f ? "bg-purple-500/20 text-purple-300 border border-purple-500/30" : "text-slate-400"
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          <div className="space-y-2 max-h-[420px] overflow-y-auto">
            {filtered.length === 0 ? (
              <div className="glass rounded-xl border border-slate-800 p-6 text-center text-xs text-slate-500">
                No {filter} auctions yet. Mint an NFT and list it in Escrow to begin.
              </div>
            ) : (
              filtered.map((a) => (
                <button
                  key={a.id}
                  onClick={() => setSelectedId(a.id)}
                  className={`w-full text-left rounded-xl p-3 border transition cursor-pointer ${
                    selectedAuction?.id === a.id
                      ? "bg-purple-950/35 border-purple-500/50"
                      : "bg-slate-900/60 border-slate-800 hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">{a.nft_name}</span>
                    <span className="text-xs font-mono font-bold text-emerald-400">
                      ${Number(a.current_bid || a.start_price).toFixed(2)}
                    </span>
                  </div>
                  <p className="text-[10px] font-mono text-slate-400 mt-1">
                    Token #{a.token_id} · {a.settled ? "Settled" : "Escrowed"}
                  </p>
                </button>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-7">
          <AuctionPanel
            auction={selectedAuction}
            onRefresh={load}
            onLogsChange={onLogsChange}
            onStepChange={onStepChange}
          />
        </div>
      </div>
    </div>
  );
}
