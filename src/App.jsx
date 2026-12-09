import { useState } from "react";
import { ACTIVE_CHAIN, IS_MAINNET } from "./config/networks.js";
import { useRealWallet } from "./hooks/useRealWallet.js";
import WalletConnect from "./components/WalletConnect.jsx";
import OnRampModal from "./components/OnRampModal.jsx";
import WalletDashboard from "./components/WalletDashboard.jsx";
import LeftPanel from "./components/LeftPanel.jsx";
import RightPanel from "./components/RightPanel.jsx";
import SwapPanel from "./components/SwapPanel.jsx";
import EngineLog from "./components/EngineLog.jsx";
import MyNFTs from "./pages/MyNFTs.jsx";
import AuctionMarket from "./pages/AuctionMarket.jsx";

export default function App() {
  const wallet = useRealWallet();
  const [activeTab, setActiveTab] = useState("wallet"); // wallet | mint | swap | my-nfts | auction
  const [onRampOpen, setOnRampOpen] = useState(false);

  const [step, setStep] = useState(0);
  const [logs, setLogs] = useState([]);

  const tabs = [
    { id: "wallet", label: "Real-Time Wallet" },
    { id: "mint", label: "Badge Minter" },
    { id: "swap", label: "Swap A → B" },
    { id: "my-nfts", label: "My NFTs" },
    { id: "auction", label: "Escrow Auctions" },
  ];

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ background: "radial-gradient(ellipse at 20% 0%, #0a1f16 0%, #050b12 60%)" }}
    >
      <header className="border-b border-slate-800/80 glass px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="text-sm font-bold text-white">UGF Wallet v2</span>
          <span
            className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${
              IS_MAINNET
                ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                : "bg-blue-500/20 text-blue-300 border-blue-500/40"
            }`}
          >
            {ACTIVE_CHAIN.name}
          </span>
        </div>

        <nav className="flex flex-wrap bg-slate-900/70 p-1 rounded-xl border border-slate-800 gap-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                activeTab === t.id
                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>

        <WalletConnect
          isCorrectChain={wallet.isCorrectChain}
          onSwitchChain={wallet.switchToActiveChain}
          isSwitching={wallet.isSwitching}
        />
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto p-6 space-y-6">
        {activeTab === "wallet" && (
          <WalletDashboard
            wallet={wallet}
            onOpenOnRamp={() => setOnRampOpen(true)}
            onNavigate={setActiveTab}
          />
        )}

        {activeTab === "mint" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-4 glass rounded-2xl border border-slate-800 p-5">
              <LeftPanel />
            </div>
            <div className="lg:col-span-4 glass rounded-2xl border border-emerald-500/25 p-5">
              <RightPanel
                wallet={wallet}
                onStepChange={setStep}
                onLogsChange={setLogs}
                onOpenOnRamp={() => setOnRampOpen(true)}
                onNavigate={setActiveTab}
              />
            </div>
            <div className="lg:col-span-4 glass rounded-2xl border border-slate-800 p-5">
              <EngineLog step={step} logs={logs} />
            </div>
          </div>
        )}

        {activeTab === "swap" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 glass rounded-2xl border border-blue-500/25 p-5">
              <SwapPanel wallet={wallet} onStepChange={setStep} onLogsChange={setLogs} />
            </div>
            <div className="lg:col-span-5 glass rounded-2xl border border-slate-800 p-5">
              <EngineLog
                step={step}
                logs={logs}
                labels={["Quote", "Approve", "Simulate", "Swap", "Confirmed"]}
              />
            </div>
          </div>
        )}

        {activeTab === "my-nfts" && <MyNFTs onNavigate={setActiveTab} />}

        {activeTab === "auction" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-8">
              <AuctionMarket
                onNavigate={setActiveTab}
                onStepChange={setStep}
                onLogsChange={setLogs}
              />
            </div>
            <div className="lg:col-span-4 glass rounded-2xl border border-slate-800 p-5">
              <EngineLog
                step={step}
                logs={logs}
                labels={["Approve", "EIP-712", "Verify", "Escrow", "Settled"]}
              />
            </div>
          </div>
        )}
      </main>

      <OnRampModal
        isOpen={onRampOpen}
        onClose={() => setOnRampOpen(false)}
        address={wallet.address}
        onClaimFaucet={wallet.claimStagingFaucet}
      />
    </div>
  );
}
