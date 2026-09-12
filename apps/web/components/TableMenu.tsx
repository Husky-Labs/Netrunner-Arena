"use client";

import { useEffect, useState } from "react";

/**
 * The only chrome on the table: a small menu button in the top-right corner
 * holding what used to be a full header bar (who you're playing, History,
 * Rewind, Quit). Closes on Escape, on an outside click, or after picking an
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
    <div className="relative">
      <button
        type="button"
        aria-label="Game menu"
        aria-expanded={open}
        className="focus-ring flex h-8 w-8 items-center justify-center rounded-full border border-line bg-ink/70 text-base text-[#9aa3b8] backdrop-blur-sm hover:border-accent hover:text-accent"
        onClick={() => setOpen((o) => !o)}
      >
        {"⚙︎"}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-[70]" aria-hidden onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-10 z-[71] flex w-56 flex-col gap-0.5 rounded-lg border border-line bg-panel p-1 shadow-lg">
            <span className="px-3 py-1.5 text-[11px] text-[#9aa3b8]">{caption}</span>
            {item("History", onHistory)}
            {item("Rewind to start of turn", onRewind)}
            {item("Quit to home", onQuit)}
          </div>
        </>
      )}
    </div>
  );
}
