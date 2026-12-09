import { useAccount, useConnect, useDisconnect } from "wagmi";
import { ACTIVE_CHAIN } from "../config/networks.js";

export default function WalletConnect({ isCorrectChain, onSwitchChain, isSwitching }) {
  const { address, isConnected } = useAccount();
  const { connectors, connect, isPending } = useConnect();
  const { disconnect } = useDisconnect();

  if (!isConnected) {
    return (
      <div className="flex flex-wrap gap-2">
        {connectors.map((connector) => (
          <button
            key={connector.uid}
            onClick={() => connect({ connector })}
            disabled={isPending}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 transition cursor-pointer disabled:opacity-50"
          >
            {isPending ? "Connecting…" : `Connect ${connector.name}`}
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      {!isCorrectChain && (
        <button
          onClick={onSwitchChain}
          disabled={isSwitching}
          className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 cursor-pointer"
        >
          {isSwitching ? "Switching…" : `Switch to ${ACTIVE_CHAIN.name}`}
        </button>
      )}
      <span className="px-2.5 py-1 rounded-lg text-xs font-mono bg-slate-800/80 text-slate-200 border border-slate-700">
        {address?.slice(0, 6)}…{address?.slice(-4)}
      </span>
      <button
        onClick={() => disconnect()}
        className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-800 hover:bg-red-950/50 text-slate-400 hover:text-red-300 border border-slate-700 transition cursor-pointer"
      >
        Disconnect
      </button>
    </div>
  );
}
