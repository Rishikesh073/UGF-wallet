import { useAccount, useConnect, useDisconnect } from "wagmi";
import { ACTIVE_CHAIN } from "../config/networks.js";

export default function WalletConnect({ isCorrectChain, onSwitchChain, isSwitching }) {
  const { address, isConnected } = useAccount();
  const { connectors, connect, isPending, error: connectError } = useConnect();
  const { disconnect } = useDisconnect();

  if (!isConnected) {
    const errMsg = connectError?.shortMessage || connectError?.message;
    return (
      <div className="flex flex-col items-end gap-1.5">
        <div className="flex flex-wrap gap-2">
          {connectors.map((connector) => {
            const label = connector.name === "Injected" ? "MetaMask / Browser" : connector.name;
            return (
              <button
                key={connector.uid}
                type="button"
                onClick={() => connect({ connector })}
                disabled={isPending}
                className="ugf-btn ugf-btn-sm"
              >
                {isPending ? "Connecting…" : label}
              </button>
            );
          })}
        </div>
        {errMsg && (
          <p role="alert" className="text-xs font-semibold bg-pink text-ink px-3 py-1 rounded-full m-0">
            {errMsg.includes("Provider not found")
              ? "No browser wallet extension (e.g. MetaMask) detected in this browser."
              : errMsg}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {!isCorrectChain && (
        <button
          type="button"
          onClick={onSwitchChain}
          disabled={isSwitching}
          className="ugf-btn ugf-btn-sm"
        >
          {isSwitching ? "Switching…" : `Switch to ${ACTIVE_CHAIN.name}`}
        </button>
      )}
      <span className="px-3.5 py-2 rounded-full text-sm font-mono font-semibold bg-lavender text-ink">
        {address?.slice(0, 6)}…{address?.slice(-4)}
      </span>
      <button
        type="button"
        onClick={() => disconnect()}
        className="ugf-btn ugf-btn-outline ugf-btn-sm"
      >
        Disconnect
      </button>
    </div>
  );
}
