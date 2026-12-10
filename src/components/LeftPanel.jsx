export default function LeftPanel() {
  const items = [
    {
      title: "1. Native Gas Blockers",
      body: 'Holding USDC or fiat isn’t enough—users hit "Insufficient ETH for gas" before minting or swapping.',
      bg: "#ffd23f",
      rot: "-1.5deg",
    },
    {
      title: "2. Blind Signing & Unlimited Approvals",
      body: "Legacy dApps request infinite token approvals without pre-sign EVM simulation or allowance revocation tools.",
      bg: "#ffc4e1",
      rot: "1.5deg",
    },
    {
      title: "3. Non-Atomic Auction Risk",
      body: "Unverified off-chain bids allow ghost bidding, signature spoofing, and non-atomic NFT/payment settlement.",
      bg: "#ece9ff",
      rot: "-1deg",
    },
  ];

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-[28px] font-extrabold m-0">Without UGF + Escrow</h3>
          <p className="text-base text-ink/75 m-0 mt-1">
            Traditional Web3 friction that UGF Wallet v2 eliminates
          </p>
        </div>
        <span className="px-3.5 py-1.5 rounded-full text-xs font-extrabold uppercase bg-pink text-ink">
          The Problem
        </span>
      </div>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-6">
        {items.map((item) => (
          <article
            key={item.title}
            className="ugf-card min-h-[180px]"
            style={{ background: item.bg, "--r": item.rot }}
          >
            <strong className="text-[22px] leading-tight">{item.title}</strong>
            <p className="text-base text-ink/85 m-0">{item.body}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
