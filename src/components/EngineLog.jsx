import { useState } from "react";

export default function EngineLog({
  step = 0,
  logs = [],
  labels = ["Simulate", "Approve", "Guard", "Execute", "Confirmed"],
}) {
  const [open, setOpen] = useState(false);
  const confirmed = step === 5 || logs.some((entry) => ["VERIFIED", "SETTLED"].includes(entry.tag));
  const displayStep = confirmed ? 5 : step;

  return (
    <section className="ugf-panel">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-[22px] font-extrabold m-0">Execution &amp; Security Log</h3>
          <p className="text-sm text-ink/70 m-0 mt-1">
            Pre-sign simulation, EIP-712 signatures &amp; on-chain receipts ({logs.length}{" "}
            {logs.length === 1 ? "entry" : "entries"})
          </p>
        </div>
        <button
          type="button"
          className="ugf-btn ugf-btn-outline ugf-btn-sm"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? "Hide log" : "Show log"}
        </button>
      </div>

      {/* Stepper */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mt-5">
        {labels.map((label, idx) => {
          const num = idx + 1;
          const active = displayStep === num;
          const done = displayStep > num || displayStep === 5;
          return (
            <div
              key={label}
              className={`rounded-2xl px-3 py-2 text-center text-xs font-extrabold transition ${
                done
                  ? "bg-aqua text-ink"
                  : active
                  ? "bg-yellow text-ink"
                  : "bg-surface-input text-ink/50"
              }`}
            >
              {label}
            </div>
          );
        })}
      </div>

      {open && (
        <div className="mt-5 rounded-2xl bg-surface-input p-4 space-y-2 max-h-[340px] overflow-y-auto">
          {logs.length === 0 ? (
            <p className="text-sm text-ink/60 text-center py-6 m-0">
              Start an action above to inspect live pre-sign simulations and transaction receipts.
            </p>
          ) : (
            logs.map((entry, idx) => (
              <div key={idx} className="text-sm font-mono flex items-start gap-2.5 py-1 border-b border-ink/10 last:border-b-0">
                <span className="text-xs text-ink/50 shrink-0 mt-0.5">{entry.time}</span>
                <span
                  className={`text-xs px-2 py-0.5 rounded-full shrink-0 font-extrabold ${
                    entry.type === "error"
                      ? "bg-pink text-ink"
                      : entry.type === "warn"
                      ? "bg-yellow text-ink"
                      : entry.type === "success"
                      ? "bg-aqua text-ink"
                      : "bg-lavender text-ink"
                  }`}
                >
                  {entry.tag || "LOG"}
                </span>
                <span className="text-ink break-words">{entry.msg}</span>
              </div>
            ))
          )}
        </div>
      )}
    </section>
  );
}
