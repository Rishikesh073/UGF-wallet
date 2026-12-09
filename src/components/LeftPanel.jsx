export default function LeftPanel() {
  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-base font-bold text-slate-200">Without UGF + Escrow</h2>
          <p className="text-[11px] text-slate-500 mt-0.5">Traditional Web3 Friction</p>
        </div>
        <span className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase bg-red-900/60 text-red-300">
          The Problem
        </span>
      </div>

      <div className="space-y-3 text-xs">
        <div className="rounded-xl border border-orange-500/35 bg-orange-950/20 p-3.5">
          <p className="font-bold text-orange-300 mb-1">1. Native Gas Blockers</p>
          <p className="text-slate-300 leading-relaxed">
            Holding USDC or fiat isn&apos;t enough—users hit &ldquo;Insufficient ETH for gas&rdquo; before minting or swapping.
          </p>
        </div>

        <div className="rounded-xl border border-red-500/35 bg-red-950/25 p-3.5">
          <p className="font-bold text-red-300 mb-1">2. Blind Signing &amp; Unlimited Approvals</p>
          <p className="text-slate-300 leading-relaxed">
            Legacy dApps request infinite token approvals without pre-sign EVM simulation or allowance revocation tools.
          </p>
        </div>

        <div className="rounded-xl border border-rose-500/35 bg-rose-950/20 p-3.5">
          <p className="font-bold text-rose-300 mb-1">3. Non-Atomic Auction Risk</p>
          <p className="text-slate-300 leading-relaxed">
            Unverified off-chain bids allow ghost bidding, signature spoofing, and non-atomic NFT/payment settlement.
          </p>
        </div>
      </div>

      <div className="mt-auto pt-4">
        <button
          disabled
          className="w-full py-2.5 rounded-xl text-xs font-bold bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed"
        >
          Blocked Without Gas / Escrow
        </button>
      </div>
    </div>
  );
}
