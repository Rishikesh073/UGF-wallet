import { useState, useEffect, useCallback } from "react";
import { ACTIVE_CHAIN, IS_MAINNET } from "./config/networks.js";
import { useRealWallet } from "./hooks/useRealWallet.js";
import { useAuthAndNotifications } from "./hooks/useAuthAndNotifications.js";
import WalletConnect from "./components/WalletConnect.jsx";
import NotificationBell from "./components/NotificationBell.jsx";
import OnRampModal from "./components/OnRampModal.jsx";
import HomeView from "./components/HomeView.jsx";
import WalletDashboard from "./components/WalletDashboard.jsx";
import RightPanel from "./components/RightPanel.jsx";
import SwapPanel from "./components/SwapPanel.jsx";
import EngineLog from "./components/EngineLog.jsx";
import MyNFTs from "./pages/MyNFTs.jsx";
import AuctionMarket from "./pages/AuctionMarket.jsx";

const NAV_ITEMS = [
  { id: "home", label: "Home" },
  { id: "wallet", label: "Wallet" },
  { id: "mint", label: "Mint" },
  { id: "swap", label: "Swap" },
  { id: "my-nfts", label: "My NFTs" },
  { id: "auctions", label: "Auctions" },
];

const ROUTE_IDS = new Set(NAV_ITEMS.map((t) => t.id));

function parseHash() {
  const raw = window.location.hash.replace(/^#/, "");
  if (raw === "how" || raw === "services") return { page: "home", anchor: raw };
  if (raw === "auction") return { page: "auctions", anchor: null };
  return { page: ROUTE_IDS.has(raw) ? raw : "home", anchor: null };
}

export default function App() {
  const wallet = useRealWallet();
  const auth = useAuthAndNotifications();
  const [activeTab, setActiveTab] = useState(() => parseHash().page);
  const [onRampOpen, setOnRampOpen] = useState(false);
  const [auctionDraftToken, setAuctionDraftToken] = useState(null);
  const [focusAuctionId, setFocusAuctionId] = useState(null);
  const [focusAuctionFilter, setFocusAuctionFilter] = useState("community");
  const [scrollPct, setScrollPct] = useState(0);

  const [step, setStep] = useState(0);
  const [logs, setLogs] = useState([]);
  const [auctionActivities, setAuctionActivities] = useState({});
  const updateAuctionActivity = useCallback((auctionId, next) => {
    setAuctionActivities((current) => ({
      ...current,
      [auctionId]: typeof next === "function" ? next(current[auctionId] || { step: 0, logs: [] }) : next,
    }));
  }, []);

  const navigate = useCallback((tab) => {
    const target = tab === "auction" ? "auctions" : ROUTE_IDS.has(tab) ? tab : "home";
    if (window.location.hash !== `#${target}`) {
      window.location.hash = `#${target}`;
    } else {
      setActiveTab(target);
      window.scrollTo({ top: 0 });
    }
  }, []);

  // Hash routing listener
  useEffect(() => {
    const onHash = () => {
      const { page, anchor } = parseHash();
      setActiveTab(page);
      setStep(0);
      setLogs([]);
      if (anchor) {
        setTimeout(() => {
          document.getElementById(anchor)?.scrollIntoView({ behavior: "smooth" });
        }, 50);
      } else {
        window.scrollTo({ top: 0 });
      }
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  // Scroll progress bar
  useEffect(() => {
    const onScroll = () => {
      const h = document.documentElement;
      const denom = h.scrollHeight - h.clientHeight || 1;
      setScrollPct(Math.min(100, Math.max(0, (h.scrollTop / denom) * 100)));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [activeTab]);

  // IntersectionObserver for .rise animations (always reveals on fallback)
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      document.querySelectorAll(".rise").forEach((el) => el.classList.add("in"));
      return;
    }

    document.documentElement.classList.add("js-anim");

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("in");
            io.unobserve(entry.target);
            setTimeout(() => {
              entry.target.style.transitionDelay = "";
            }, 900);
          }
        });
      },
      { threshold: 0.05 }
    );

    const observeAllRise = () => {
      document.querySelectorAll(".rise:not(.in)").forEach((el) => io.observe(el));
    };

    const startDelay = activeTab === "home" ? 300 : 50;
    const t1 = setTimeout(observeAllRise, startDelay);

    // Watch for asynchronously mounted .rise elements (e.g. MyNFTs, Auctions)
    const mo = new MutationObserver(() => {
      observeAllRise();
    });
    mo.observe(document.body, { childList: true, subtree: true });

    // Safety fallback so content never stays hidden
    const t2 = setTimeout(() => {
      document.querySelectorAll(".rise").forEach((el) => el.classList.add("in"));
    }, 1200);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      mo.disconnect();
      io.disconnect();
    };
  }, [activeTab]);

  const handleStartAuctionFromNft = (nft) => {
    setAuctionDraftToken(nft);
    navigate("auctions");
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Page-load opener curtain (once per page load) */}
      <div className="ugf-opener" aria-hidden="true">
        <i style={{ background: "#ffd23f" }} />
        <i style={{ background: "#a9f0ff", animationDelay: "0.1s" }} />
        <i style={{ background: "#ffc4e1", animationDelay: "0.2s" }} />
        <i style={{ background: "#ffffff", animationDelay: "0.3s" }} />
        <b>UGF Wallet</b>
      </div>

      {/* Scroll progress bar */}
      <div className="ugf-scroll-bar" style={{ width: `${scrollPct}%` }} aria-hidden="true" />

      {/* Header */}
      <header className="ugf-wrap w-full pt-5 pb-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <a
            href="#home"
            className="text-[26px] font-extrabold tracking-tight no-underline text-ink"
          >
            UGF Wallet
          </a>
          <span
            className={`text-xs font-extrabold uppercase px-3 py-1 rounded-full ${
              IS_MAINNET ? "bg-yellow text-ink" : "bg-lavender text-ink"
            }`}
          >
            {ACTIVE_CHAIN.name}
          </span>
        </div>

        <nav aria-label="Sections" className="flex flex-wrap gap-1">
          {NAV_ITEMS.map((item) => {
            const current = activeTab === item.id;
            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                aria-current={current ? "page" : undefined}
                className={`px-4 py-2.5 rounded-full text-base font-semibold no-underline transition ${
                  current ? "bg-ink text-white" : "text-ink hover:bg-lavender"
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        <div className="flex flex-wrap items-center gap-2">
          <NotificationBell
            auth={auth}
            onNavigateAuctions={(auctionId, notification) => {
              if (auctionId) setFocusAuctionId(auctionId);
              setFocusAuctionFilter(notification?.message?.startsWith("New bid received") ? "received" : "community");
              navigate("auctions");
            }}
          />
          {(activeTab === "wallet" || activeTab === "mint" || wallet.isConnected) && (
            <WalletConnect
              isCorrectChain={wallet.isCorrectChain}
              onSwitchChain={wallet.switchToActiveChain}
              isSwitching={wallet.isSwitching}
            />
          )}
        </div>
      </header>

      {/* Live Community Notification Toast */}
      {auth.liveToast && (
        <div className="ugf-wrap w-full pt-2">
          <div
            role="status"
            className="rounded-2xl bg-yellow px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-md"
          >
            <span className="text-sm font-extrabold text-ink">{auth.liveToast.message}</span>
            <div className="flex gap-2">
              {auth.liveToast.auction_id && (
                <button
                  type="button"
                  onClick={() => {
                    setFocusAuctionId(auth.liveToast.auction_id);
                    setFocusAuctionFilter(
                      auth.liveToast.message?.startsWith("New bid received") ? "received" : "community"
                    );
                    auth.dismissToast();
                    navigate("auctions");
                  }}
                  className="ugf-btn ugf-btn-dark ugf-btn-sm"
                >
                  View &amp; Bid
                </button>
              )}
              <button
                type="button"
                onClick={auth.dismissToast}
                className="ugf-btn ugf-btn-outline ugf-btn-sm"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="flex-1 w-full">
        {activeTab === "home" && <HomeView onNavigate={navigate} />}

        {activeTab === "wallet" && (
          <div className="ugf-wrap py-12">
            <WalletDashboard
              wallet={wallet}
              onOpenOnRamp={() => setOnRampOpen(true)}
              onNavigate={navigate}
            />
          </div>
        )}

        {activeTab === "mint" && (
          <div className="ugf-wrap py-12 space-y-10">
            <RightPanel
              wallet={wallet}
              onStepChange={setStep}
              onLogsChange={setLogs}
              onOpenOnRamp={() => setOnRampOpen(true)}
              onNavigate={navigate}
            />
            <EngineLog
              step={step}
              logs={logs}
              labels={["Guard", "Approve", "Sponsor", "Execute", "Confirmed"]}
            />
          </div>
        )}

        {activeTab === "swap" && (
          <div className="ugf-wrap py-12 space-y-8">
            <SwapPanel
              wallet={wallet}
              onStepChange={setStep}
              onLogsChange={setLogs}
            />
            <EngineLog
              step={step}
              logs={logs}
              labels={["Quote", "Approve", "Simulate", "Execute", "Confirmed"]}
            />
          </div>
        )}

        {activeTab === "my-nfts" && (
          <div className="ugf-wrap py-12">
            <MyNFTs onStartAuction={handleStartAuctionFromNft} onNavigate={navigate} />
          </div>
        )}

        {activeTab === "auctions" && (
          <div className="ugf-wrap py-12 space-y-8">
            <AuctionMarket
              draftToken={auctionDraftToken}
              focusAuctionId={focusAuctionId}
              focusFilter={focusAuctionFilter}
              onClearDraftToken={() => setAuctionDraftToken(null)}
              onNavigate={navigate}
              onStepChange={setStep}
              onLogsChange={setLogs}
              auctionActivities={auctionActivities}
              onAuctionActivityChange={updateAuctionActivity}
              onRecordTx={wallet.recordTx}
            />
            <EngineLog
              step={step}
              logs={logs}
              labels={["Prepare", "Approve", "Sign", "Submit", "Confirmed"]}
            />
          </div>
        )}
      </main>

      <OnRampModal
        isOpen={onRampOpen}
        onClose={() => setOnRampOpen(false)}
        wallet={wallet}
      />
    </div>
  );
}
