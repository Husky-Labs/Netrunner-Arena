"use client";

import { useEffect, useId, useRef, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { HOW_TO_PLAY, HOW_TO_PLAY_INTRO } from "../lib/firstGame";
import { GLOSSARY, type GlossaryId } from "../lib/glossary";
import { useHelpStore } from "../lib/helpStore";
import { useGameStore } from "../lib/store";
import { GlossaryDrawer } from "./GlossaryDrawer";

const glossaryName = (id: GlossaryId) => GLOSSARY.find((entry) => entry.id === id)?.name ?? id;

/** A glossary term as a link-styled button: closes "How to play" and opens the glossary at that term. */
export function GlossaryTermButton({ id, onOpen }: { id: GlossaryId; onOpen?: () => void }) {
  const openGlossary = useGameStore((s) => s.openGlossary);
  return (
    <button
      type="button"
      className="focus-ring rounded text-accent underline decoration-accent/40 underline-offset-2 hover:decoration-accent"
      onClick={() => {
        onOpen?.();
        openGlossary(id);
      }}
    >
      {glossaryName(id)}
    </button>
  );
}

/**
 * "How to play": the game in five short parts (`HOW_TO_PLAY`, lib/firstGame.ts),
 * each linking into the glossary. Opened from the home screen and the table's
 * ⚙ menu, and from a first-game hint. A dialog: focus moves in and stays
 * inside, and Escape, Close or a click beside it closes it, sending focus
 * back where it was. A glossary link closes it and opens the glossary there.
 *
 * `withGlossary` also mounts the glossary drawer, for the home screen, where
 * the table's isn't.
 */
export function HowToPlay({ withGlossary = false }: { withGlossary?: boolean }) {
  const open = useHelpStore((s) => s.howToPlayOpen);
  const glossary = useGameStore((s) => s.glossary);
  const closeGlossary = useGameStore((s) => s.closeGlossary);
  return (
    <>
      {open && <HowToPlayDialog />}
      {withGlossary && <GlossaryDrawer open={glossary.open} entryId={glossary.entryId} openId={glossary.opens} onClose={closeGlossary} />}
    </>
  );
}

function HowToPlayDialog() {
  const close = useHelpStore((s) => s.closeHowToPlay);
  const showHints = useHelpStore((s) => s.showHints);
  const setShowHints = useHelpStore((s) => s.setShowHints);
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const returnTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogRef.current?.focus();
    return () => {
      if (returnTo?.isConnected && returnTo.getClientRects().length > 0) returnTo.focus();
    };
  }, []);

  useEffect(() => {
    // Caught on the way down and stopped, so Escape only closes this, not something underneath.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      close();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [close]);

  const keepTabInside = (event: ReactKeyboardEvent) => {
    if (event.key !== "Tab") return;
    const buttons = dialogRef.current?.querySelectorAll<HTMLElement>("button");
    if (!buttons || buttons.length === 0) return;
    const first = buttons[0]!;
    const last = buttons[buttons.length - 1]!;
    if (event.shiftKey && (document.activeElement === first || document.activeElement === dialogRef.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-dialog flex items-center justify-center bg-black/60 p-3"
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={keepTabInside}
        className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-lg flex-col rounded-lg border border-accent bg-panel text-sm shadow-lg outline-none"
      >
        <div className="flex flex-shrink-0 items-center justify-between gap-3 border-b border-line px-4 py-3">
          <h2 id={titleId} className="font-semibold text-fg">
            How to play
          </h2>
          <button type="button" className="focus-ring text-xs text-fg-muted hover:text-accent" onClick={close}>
            Close
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          <p className="text-fg-soft">{HOW_TO_PLAY_INTRO}</p>
          {HOW_TO_PLAY.map((section) => (
            <section key={section.heading} className="mt-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-accent">{section.heading}</h3>
              <p className="mt-1 leading-relaxed text-fg-soft">{section.text}</p>
              <p className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-xs text-fg-muted">
                <span>More:</span>
                {section.terms.map((id) => (
                  <GlossaryTermButton key={id} id={id} onOpen={close} />
                ))}
              </p>
            </section>
          ))}
        </div>
        <div className="flex flex-shrink-0 items-center justify-between gap-3 border-t border-line px-4 py-3">
          <button
            type="button"
            aria-pressed={showHints}
            className="focus-ring flex items-center gap-2 rounded text-xs text-fg"
            onClick={() => setShowHints(!showHints)}
          >
            <span
              aria-hidden
              className={`flex h-3.5 w-3.5 items-center justify-center rounded-sm border text-[10px] leading-none ${showHints ? "border-accent bg-accent font-bold text-ink" : "border-line"}`}
            >
              {showHints ? "✓" : ""}
            </span>
            Show hints during play
          </button>
          <button type="button" className="focus-ring rounded bg-accent px-3 py-1 text-xs font-semibold text-ink" onClick={close}>
            Got it
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
