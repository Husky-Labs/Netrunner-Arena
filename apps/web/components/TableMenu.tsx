"use client";

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";

const roundButton =
  "focus-ring flex h-8 w-8 items-center justify-center rounded-full border border-line bg-ink/70 text-base text-[#9aa3b8] backdrop-blur-sm hover:border-accent hover:text-accent";

/**
 * The only chrome on the table: small round buttons in the top-right corner.
 * ? opens the glossary and History the log, directly, since they're reached
 * for often; the ⚙ menu holds who you're playing and the rare Rewind and Quit. The menu
 * closes on Escape, on an outside click, or after picking an item.
 *
 * Rewind throws away everything since your turn began, so it asks first, and
 * says that cards you've seen since then stay known to you. `onRewind` is
 * null when Rewind isn't offered (once the game is over), and the item is
 * left out.
 */
export function TableMenu({
  caption,
  onGlossary,
  onHistory,
  onRewind,
  onQuit,
}: {
  caption: string;
  onGlossary: () => void;
  onHistory: () => void;
  onRewind: (() => void) | null;
  onQuit: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [confirmingRewind, setConfirmingRewind] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const rewindOffered = onRewind !== null;

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // The game ending under an open confirmation drops it, so it can't come back on the next game.
  useEffect(() => {
    if (!rewindOffered) setConfirmingRewind(false);
  }, [rewindOffered]);

  const closeConfirm = useCallback(() => {
    setConfirmingRewind(false);
    menuButtonRef.current?.focus();
  }, []);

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
      <button type="button" aria-label="Glossary" title="Glossary" className={`${roundButton} font-semibold`} onClick={onGlossary}>
        ?
      </button>
      <button type="button" aria-label="History" title="History" className={roundButton} onClick={onHistory}>
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
          <path d="M3 3v5h5" />
          <path d="M12 7v5l3 2" />
        </svg>
      </button>
      <div className="relative">
        <button
          ref={menuButtonRef}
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
              {rewindOffered && item("Rewind to start of your turn…", () => setConfirmingRewind(true))}
              {item("Quit to home", onQuit)}
            </div>
          </>
        )}
      </div>
      {confirmingRewind && onRewind && (
        <RewindConfirm
          onCancel={closeConfirm}
          onConfirm={() => {
            closeConfirm();
            onRewind();
          }}
        />
      )}
    </div>
  );
}

/**
 * Asks before rewinding, in the same form as the lethal-run warning. Rendered
 * into `document.body`: the top band it's opened from is its own stacking
 * context, below the hand and the turn controls. Focus starts on Cancel and
 * Tab stays inside; Escape or a click outside cancels.
 */
function RewindConfirm({ onCancel, onConfirm }: { onCancel: () => void; onConfirm: () => void }) {
  const titleId = useId();
  const textId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    dialogRef.current?.querySelector("button")?.focus();
  }, []);

  useEffect(() => {
    // Caught on the way down and stopped, so Escape here only cancels, rather than also dismissing a run result underneath.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      onCancel();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onCancel]);

  const keepTabInside = (event: ReactKeyboardEvent) => {
    if (event.key !== "Tab") return;
    const buttons = dialogRef.current?.querySelectorAll("button");
    if (!buttons || buttons.length === 0) return;
    const first = buttons[0]!;
    const last = buttons[buttons.length - 1]!;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={textId}
        onKeyDown={keepTabInside}
        className="flex max-w-sm flex-col gap-3 rounded-lg border border-accent bg-panel p-4 text-sm"
      >
        <h2 id={titleId} className="font-semibold text-[#e7e9ee]">
          Rewind to the start of your turn?
        </h2>
        <div id={textId} className="flex flex-col gap-2 text-[#c3c9d6]">
          <p>Everything since your turn began is undone, and play picks up from there.</p>
          <p>Cards you&apos;ve seen since then (accessed, drawn or revealed) stay known to you.</p>
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" className="focus-ring rounded border border-line px-3 py-1 text-xs" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="focus-ring rounded bg-accent px-3 py-1 text-xs font-semibold text-ink" onClick={onConfirm}>
            Rewind
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
