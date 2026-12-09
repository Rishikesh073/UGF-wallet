export default function EngineLog({ step = 0, logs = [], labels = ["Simulate", "Approve", "Guard", "Execute", "Confirmed"] }) {
  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h2 className="text-sm font-bold text-white">Security & Execution Telemetry</h2>
          <p className="text-[11px] text-slate-400">Pre-sign simulation, EIP-712 & on-chain receipts</p>
        </div>
        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-emerald-400 border border-slate-700">
          LIVE
        </span>
      </div>

      {/* Stepper */}
      <div className="grid grid-cols-5 gap-1.5 mb-4">
        {labels.map((label, idx) => {
          const num = idx + 1;
          const active = step === num;
          const done = step > num || step === 5;
          return (
            <div
              key={label}
              className={`rounded-lg px-2 py-1.5 text-center border text-[10px] font-semibold transition ${
                done
                  ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300"
                  : active
                  ? "bg-blue-500/20 border-blue-500/40 text-blue-300"
                  : "bg-slate-900/70 border-slate-800 text-slate-500"
              }`}
            >
              {label}
            </div>
          );
        })}
      </div>

      {/* Logs */}
      <div className="flex-1 rounded-xl bg-slate-950/80 border border-slate-800 p-3 overflow-y-auto space-y-2 min-h-[220px] max-h-[420px]">
        {logs.length === 0 ? (
          <div className="h-full flex items-center justify-center text-xs text-slate-500 text-center px-4">
            Start a mint, swap, or auction action to watch live pre-sign simulations and execution proofs.
          </div>
        ) : (
          logs.map((entry, idx) => (
            <div key={idx} className="log-entry text-xs font-mono leading-relaxed flex items-start gap-2">
              <span className="text-[10px] text-slate-500 shrink-0 mt-0.5">{entry.time}</span>
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded shrink-0 font-bold ${
                  entry.type === "error"
                    ? "bg-red-950 text-red-400"
                    : entry.type === "warn"
                    ? "bg-amber-950 text-amber-300"
                    : entry.type === "success"
                    ? "bg-emerald-950 text-emerald-400"
                    : "bg-slate-800 text-blue-300"
                }`}
              >
                {entry.tag || "LOG"}
              </span>
              <span className="text-slate-200 break-words">{entry.msg}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
