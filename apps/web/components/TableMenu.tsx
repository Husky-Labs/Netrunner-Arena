"use client";

import { useEffect, useState } from "react";

const roundButton =
  "focus-ring flex h-8 w-8 items-center justify-center rounded-full border border-line bg-ink/70 text-base text-[#9aa3b8] backdrop-blur-sm hover:border-accent hover:text-accent";

/**
 * The only chrome on the table: two small round buttons in the top-right
 * corner. History opens the log directly, since it's reached for often; the
 * ⚙ menu holds who you're playing and the rare, can't-be-undone Rewind and
 * Quit. The menu closes on Escape, on an outside click, or after picking an
 * item.
 */
export function TableMenu({
  caption,
  onHistory,
  onRewind,
  onQuit,
}: {
  caption: string;
  onHistory: () => void;
  onRewind: () => void;
  onQuit: () => void;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const item = (label: string, onSelect: () => void) => (
    <button
      type="button"
      className="focus-ring w-full rounded px-3 py-1.5 text-left text-xs text-[#e7e9ee] hover:bg-ink"
      onClick={() => {
        setOpen(false);
        onSelect();
      }}
    >
      {label}
    </button>
  );

  return (
    <div className="flex items-start gap-2">
      <button type="button" aria-label="History" title="History" className={roundButton} onClick={onHistory}>
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
          <path d="M3 3v5h5" />
          <path d="M12 7v5l3 2" />
        </svg>
      </button>
      <div className="relative">
        <button
          type="button"
          aria-label="Game menu"
          aria-expanded={open}
          title="Game menu"
          className={roundButton}
          onClick={() => setOpen((o) => !o)}
        >
          {"⚙︎"}
        </button>
        {open && (
          <>
            <div className="fixed inset-0 z-[70]" aria-hidden onClick={() => setOpen(false)} />
            <div className="absolute right-0 top-10 z-[71] flex w-56 flex-col gap-0.5 rounded-lg border border-line bg-panel p-1 shadow-lg">
              <span className="px-3 py-1.5 text-[11px] text-[#9aa3b8]">{caption}</span>
              {item("Rewind to start of your turn", onRewind)}
              {item("Quit to home", onQuit)}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
