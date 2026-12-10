import { useEffect, useRef } from "react";

export default function DetailDialog({ open, title, body, ctaLabel, onCta, onClose }) {
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby="ugf-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <h3 id="ugf-dialog-title" className="text-[28px] font-extrabold leading-tight m-0">
        {title}
      </h3>
      <p className="mt-3 mb-6 text-base leading-relaxed text-ink/85">{body}</p>
      <div className="flex flex-wrap gap-3 justify-end">
        {ctaLabel && onCta && (
          <button
            type="button"
            className="ugf-btn ugf-btn-dark ugf-btn-sm"
            onClick={() => {
              onClose();
              onCta();
            }}
          >
            {ctaLabel}
          </button>
        )}
        <button type="button" className="ugf-btn ugf-btn-sm" onClick={onClose}>
          Close
        </button>
      </div>
    </dialog>
  );
}
