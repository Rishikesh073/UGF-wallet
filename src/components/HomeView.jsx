import { useState, useEffect } from "react";
import { IS_MAINNET } from "../config/networks.js";
import { PAYMENT_TOKEN } from "../config/tokens.js";
import { fetchAuctions } from "../lib/supabase.js";
import DetailDialog from "./DetailDialog.jsx";
import LeftPanel from "./LeftPanel.jsx";

const HERO_BADGES = [
  {
    name: "Pioneer Token",
    rarity: "Rare",
    cap: "1,000 max",
    price: "1.00",
    bg: "#ffc4e1",
    rot: "-6deg",
    delay: "0s",
    info: `Rare tier, limited to 1,000 badges. Costs 1.00 ${PAYMENT_TOKEN.symbol}.`,
    shape: <path d="M50 14L84 78H16Z" />,
  },
  {
    name: "Legend Edition",
    rarity: "Legendary",
    cap: "250 max",
    price: "5.00",
    bg: "#ffd23f",
    rot: "2deg",
    delay: "-3.5s",
    info: `Legendary tier and the scarcest, limited to 250 badges. Costs 5.00 ${PAYMENT_TOKEN.symbol}.`,
    shape: <path d="M50 12L60 39L89 40L66 58L74 86L50 70L26 86L34 58L11 40L40 39Z" />,
  },
  {
    name: "Builder Badge",
    rarity: "Uncommon",
    cap: "5,000 max",
    price: "0.25",
    bg: "#a9f0ff",
    rot: "6deg",
    delay: "-2s",
    info: `Uncommon tier, limited to 5,000 badges. Costs 0.25 ${PAYMENT_TOKEN.symbol}.`,
    shape: <path d="M50 14L82 32V68L50 86L18 68V32Z" />,
  },
];

const FEATURES = [
  {
    title: "Wallet",
    summary: "Balances with dollar values",
    more: "Prices refresh every few seconds. Review and revoke token approvals. Testnet faucets have a 1 hour cooldown; mainnet users can add funds through Coinbase Onramp or Transak.",
    bg: "#ece9ff",
    route: "wallet",
  },
  {
    title: "Badge minting",
    summary: `Four tiers from 0.08 ${PAYMENT_TOKEN.symbol}`,
    more: `Hacker Pass 0.08 (unlimited), Builder Badge 0.25 (5,000), Pioneer Token 1.00 (1,000) and Legend Edition 5.00 (250), priced in ${PAYMENT_TOKEN.symbol}.`,
    bg: "#ffd23f",
    route: "mint",
  },
  {
    title: "Token swap",
    summary: "Trade one token for another",
    more: "On Base Sepolia, our own AMM pool charges 0.30% and protects you with a minimum received amount and a deadline. On Base Mainnet, quotes come from 0x.",
    bg: "#a9f0ff",
    route: "swap",
  },
  {
    title: "My NFTs",
    summary: "Your badges in one gallery",
    more: "See every BadgeNFT v2 you own and send one to escrow auction after approving the auction contract.",
    bg: "#ffc4e1",
    route: "my-nfts",
  },
  {
    title: "Escrow auctions",
    summary: "The contract holds the NFT",
    more: "Bids are EIP-712 signed messages checked against your on-chain balance and allowance. At settlement, the NFT and payment move together in one transaction.",
    bg: "#ece9ff",
    route: "auctions",
  },
  {
    title: "Safety",
    summary: "Server secrets stay on the server",
    more: "Private keys and service keys are never shipped to the browser. Settlement is confirmed from the on-chain transaction receipt.",
    bg: "#ffd23f",
    route: null,
  },
];

function formatCountdown(endsAt) {
  const diff = Math.max(0, Math.floor((new Date(endsAt).getTime() - Date.now()) / 1000));
  const mins = Math.floor(diff / 60);
  const secs = diff % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function HomeView({ onNavigate }) {
  const [dialog, setDialog] = useState(null);
  const [liveAuction, setLiveAuction] = useState(null);
  const [countdown, setCountdown] = useState("00:00");

  // Pointer parallax for hero badges
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const onMove = (e) => {
      document.querySelectorAll(".ugf-hero-badge").forEach((el, i) => {
        el.style.setProperty("--mx", `${(e.clientX / window.innerWidth - 0.5) * (i + 1) * 14}px`);
        el.style.setProperty("--my", `${(e.clientY / window.innerHeight - 0.5) * (i + 1) * 10}px`);
      });
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  // Load real active auction for the preview (never show invented numbers)
  useEffect(() => {
    let cancelled = false;
    fetchAuctions()
      .then((list) => {
        if (cancelled || !Array.isArray(list)) return;
        const active = list.find((a) => !a.settled && new Date(a.ends_at).getTime() > Date.now());
        setLiveAuction(active || null);
      })
      .catch(() => {
        if (!cancelled) setLiveAuction(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!liveAuction?.ends_at) return;
    const update = () => setCountdown(formatCountdown(liveAuction.ends_at));
    update();
    const iv = setInterval(update, 1000);
    return () => clearInterval(iv);
  }, [liveAuction]);

  return (
    <div>
      {/* Hero */}
      <div className="ugf-wrap flex flex-wrap gap-10 items-center min-h-[560px] py-8">
        <div className="rise flex-1 basis-[420px]">
          <h1 className="text-[clamp(48px,8.5vw,104px)] font-extrabold leading-[0.92] tracking-[-0.04em] m-0">
            {IS_MAINNET ? "Badges, swaps & escrow on Base." : "Mint a badge with sponsored gas."}
          </h1>
          <p className="mt-6 text-lg text-ink/85 max-w-[54ch]">
            {IS_MAINNET
              ? "UGF Wallet is one place to hold tokens, mint badge NFTs, swap via 0x, and bid in atomic escrow auctions on Base Mainnet."
              : "UGF Wallet is one place to hold tokens, mint badge NFTs, swap and bid in escrow auctions. On Base Sepolia, badge minting uses UGF gas sponsorship (first-time token approval is sent from your wallet)."}
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <a className="ugf-btn" href="#how">
              How it works
            </a>
            <button type="button" className="ugf-btn ugf-btn-dark" onClick={() => onNavigate("mint")}>
              Open Badge Minter
            </button>
          </div>
        </div>

        <div className="flex-1 basis-[340px] flex flex-wrap gap-4 justify-center items-center min-h-[360px]">
          {HERO_BADGES.map((b) => (
            <button
              key={b.name}
              type="button"
              className="ugf-badge ugf-hero-badge"
              style={{ background: b.bg, "--r": b.rot, animationDelay: b.delay }}
              onClick={() =>
                setDialog({
                  title: b.name,
                  body: b.info,
                  ctaLabel: "Go to Mint",
                  onCta: () => onNavigate("mint"),
                })
              }
            >
              <svg viewBox="0 0 100 100" className="w-[84px] fill-ink" aria-hidden="true">
                {b.shape}
              </svg>
              <strong className="text-[21px] leading-[1.1]">{b.name}</strong>
              <span className="text-center">
                {b.rarity}
                <br />
                {b.cap}
              </span>
              <b className="mt-auto text-lg">{b.price}</b>
            </button>
          ))}
        </div>
      </div>

      {/* What we offer */}
      <section className="ugf-wrap py-[72px]" id="services">
        <h2 className="rise text-[clamp(34px,5vw,56px)] font-extrabold leading-none tracking-[-0.02em] mb-7">
          What we offer
        </h2>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-7">
          {FEATURES.map((f, i) => (
            <button
              key={f.title}
              type="button"
              className="ugf-card rise cursor-pointer"
              style={{
                background: f.bg,
                "--r": i % 2 ? "2deg" : "-2deg",
                transitionDelay: `${(i % 3) * 0.1}s`,
              }}
              onClick={() =>
                setDialog({
                  title: f.title,
                  body: f.more,
                  ctaLabel: f.route ? `Open ${f.title}` : null,
                  onCta: f.route ? () => onNavigate(f.route) : null,
                })
              }
            >
              <strong className="text-[30px] leading-[1.05]">{f.title}</strong>
              <span>{f.summary}</span>
              <em className="mt-auto not-italic font-extrabold">Show details</em>
            </button>
          ))}
        </div>
      </section>

      {/* Live auction preview — shown ONLY when a real active auction exists */}
      {liveAuction && (
        <section className="ugf-wrap py-[48px]">
          <div className="ugf-auction-box rise flex flex-wrap gap-8 justify-between items-center">
            <div>
              <h3 className="text-[28px] font-extrabold m-0">
                Live auction: {liveAuction.nft_name || `Badge #${liveAuction.token_id}`}
              </h3>
              <p className="mt-2 text-white/85">
                Top bid{" "}
                <strong className="text-yellow">
                  {Number(liveAuction.current_bid || liveAuction.start_price || 0).toFixed(2)}{" "}
                  {PAYMENT_TOKEN.symbol}
                </strong>
                <br />A bid in the last 2 minutes extends the clock.
              </p>
              <button
                type="button"
                className="ugf-btn mt-4"
                onClick={() => onNavigate("auctions")}
              >
                Open Escrow Auctions
              </button>
            </div>
            <div className="ugf-time">{countdown}</div>
          </div>
        </section>
      )}

      {/* Without UGF + Escrow comparison (Home only) */}
      <div className="ugf-wrap py-[48px]">
        <LeftPanel />
      </div>

      {/* How it works */}
      <section className="ugf-wrap py-[72px]" id="how">
        <h2 className="rise text-[clamp(34px,5vw,56px)] font-extrabold leading-none tracking-[-0.02em] mb-7">
          How it works
        </h2>
        <ol className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-6 pl-6">
          <li className="rise">
            <h3 className="text-[24px] font-extrabold m-0">Connect</h3>
            <p className="mt-1 text-ink/80">Link your wallet on Base.</p>
          </li>
          <li className="rise">
            <h3 className="text-[24px] font-extrabold m-0">Fund</h3>
            <p className="mt-1 text-ink/80">
              {IS_MAINNET
                ? "Add USDC or ETH via Coinbase Onramp or Transak."
                : "Use test faucets on Sepolia, or a card on-ramp on mainnet."}
            </p>
          </li>
          <li className="rise">
            <h3 className="text-[24px] font-extrabold m-0">Mint or swap</h3>
            <p className="mt-1 text-ink/80">Pick a badge tier, or exchange one token for another.</p>
          </li>
          <li className="rise">
            <h3 className="text-[24px] font-extrabold m-0">Auction</h3>
            <p className="mt-1 text-ink/80">Lock a badge in escrow and collect signed bids.</p>
          </li>
        </ol>
      </section>

      {/* Good to know */}
      <section className="ugf-wrap py-[72px]">
        <h2 className="rise text-[clamp(34px,5vw,56px)] font-extrabold leading-none tracking-[-0.02em] mb-7">
          Good to know
        </h2>
        {!IS_MAINNET && (
          <details className="rise">
            <summary>Is everything gas-free?</summary>
            <p className="mt-2 text-ink/80">
              No. On Base Sepolia, UGF sponsors the badge minting call when your wallet holds 0 ETH.
              First-time token approvals, swaps, revokes, and escrow transactions are sent from your
              own wallet. Mainnet transactions always pay gas from your wallet.
            </p>
          </details>
        )}
        <details className="rise">
          <summary>Which networks are supported?</summary>
          <p className="mt-2 text-ink/80">Base Sepolia for testing and Base Mainnet.</p>
        </details>
        <details className="rise">
          <summary>Can I cancel a token approval?</summary>
          <p className="mt-2 text-ink/80">
            Yes. The Wallet view lists active allowances for the badge, swap, and auction escrow
            contracts, each with a Revoke button.
          </p>
        </details>
      </section>

      <DetailDialog
        open={Boolean(dialog)}
        title={dialog?.title || ""}
        body={dialog?.body || ""}
        ctaLabel={dialog?.ctaLabel}
        onCta={dialog?.onCta}
        onClose={() => setDialog(null)}
      />
    </div>
  );
}
