"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { EXAMPLE_FRAME_MS, HOW_TO_PLAY } from "../lib/firstGame";
import { GLOSSARY, type GlossaryId } from "../lib/glossary";
import { useHelpStore } from "../lib/helpStore";
import { useGameStore } from "../lib/store";
import { GlossaryDrawer } from "./GlossaryDrawer";
import { HowToPlayExample } from "./HowToPlayExample";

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
 * "How to play": the game in five short steps (`HOW_TO_PLAY`, lib/firstGame.ts),
 * stepped through with Back and Next (or ← →). Each step's text and glossary
 * links sit beside an example acted out by starter-deck cards
 * (`HowToPlayExample`), whose frames move on by themselves until it's
 * hovered or a frame is picked (or, with reduced
 * motion, at all). Opened from the home screen, the table's ⚙
 * menu and a first-game hint. A dialog: focus starts on Next and stays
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
  const nextRef = useRef<HTMLButtonElement>(null);
  const reduceMotion = useReducedMotion();
  const [step, setStep] = useState(0);
  const [frame, setFrame] = useState(0);
  const [paused, setPaused] = useState(false);
  const section = HOW_TO_PLAY[step]!;
  const frameCount = section.frames.length;
  const last = step === HOW_TO_PLAY.length - 1;

  useEffect(() => {
    const returnTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    nextRef.current?.focus();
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

  // With reduced motion the examples don't play by themselves; their dots step through them.
  useEffect(() => {
    if (paused || reduceMotion) return;
    const timer = setInterval(() => setFrame((f) => (f + 1) % frameCount), EXAMPLE_FRAME_MS);
    return () => clearInterval(timer);
  }, [paused, reduceMotion, frameCount, step]);

  const goTo = (next: number) => {
    if (next < 0 || next >= HOW_TO_PLAY.length) return;
    setStep(next);
    setFrame(0);
    setPaused(false);
  };

  const onKeyDown = (event: ReactKeyboardEvent) => {
    if (event.key === "ArrowRight") goTo(step + 1);
    else if (event.key === "ArrowLeft") goTo(step - 1);
    if (event.key !== "Tab") return;
    const buttons = dialogRef.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)");
    if (!buttons || buttons.length === 0) return;
    const first = buttons[0]!;
    const lastButton = buttons[buttons.length - 1]!;
    if (event.shiftKey && (document.activeElement === first || document.activeElement === dialogRef.current)) {
      event.preventDefault();
      lastButton.focus();
    } else if (!event.shiftKey && document.activeElement === lastButton) {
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
        onKeyDown={onKeyDown}
        className="flex h-[calc(100dvh-1.5rem)] w-full max-w-3xl flex-col sm:h-auto sm:max-h-[calc(100dvh-1.5rem)] rounded-lg border border-accent bg-panel text-sm shadow-lg outline-none"
      >
        <div className="flex flex-shrink-0 items-center justify-between gap-3 border-b border-line px-4 py-3">
          <h2 id={titleId} className="font-semibold text-fg">
            How to play
          </h2>
          <button type="button" className="focus-ring text-xs text-fg-muted hover:text-accent" onClick={close}>
            Close
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-4 py-4">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={step}
              initial={{ opacity: 0, x: reduceMotion ? 0 : 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: reduceMotion ? 0 : -24 }}
              transition={{ duration: reduceMotion ? 0 : 0.18 }}
              className="grid gap-4 sm:grid-cols-2 sm:items-center"
            >
              <section aria-live="polite" className="order-2 sm:order-1">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-fg-muted">
                  Step {step + 1} of {HOW_TO_PLAY.length}
                </p>
                <h3 className="mt-0.5 text-base font-semibold text-accent">{section.heading}</h3>
                <p className="mt-2 leading-relaxed text-fg-soft">{section.text}</p>
                <p className="mt-2 flex flex-wrap gap-x-2 gap-y-0.5 text-xs text-fg-muted">
                  <span>More:</span>
                  {section.terms.map((id) => (
                    <GlossaryTermButton key={id} id={id} onOpen={close} />
                  ))}
                </p>
              </section>
              <figure className="order-1 flex flex-col gap-2 sm:order-2" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
                <HowToPlayExample example={section.example} frame={frame} />
                <figcaption className="flex items-start gap-2 text-xs text-fg-soft">
                  <span className="min-h-[2.5em] flex-1">{section.frames[frame]}</span>
                  <span className="mt-1 flex flex-shrink-0 gap-1.5">
                    {section.frames.map((caption, i) => (
                      <button
                        key={i}
                        type="button"
                        aria-label={`Example ${i + 1} of ${frameCount}: ${caption}`}
                        aria-current={i === frame ? "step" : undefined}
                        className={`focus-ring h-2.5 w-2.5 rounded-full ${i === frame ? "bg-accent" : "bg-line hover:bg-fg-muted"}`}
                        onClick={() => {
                          setFrame(i);
                          setPaused(true);
                        }}
                      />
                    ))}
                  </span>
                </figcaption>
              </figure>
            </motion.div>
          </AnimatePresence>
        </div>
        <div className="flex flex-shrink-0 flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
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
          <div className="ml-auto flex items-center gap-2">
            <span className="mr-1 flex gap-1" aria-hidden>
              {HOW_TO_PLAY.map((s, i) => (
                <span key={s.heading} className={`h-1.5 w-4 rounded-full ${i === step ? "bg-accent" : i < step ? "bg-accent/40" : "bg-line"}`} />
              ))}
            </span>
            <button
              type="button"
              disabled={step === 0}
              className="focus-ring rounded border border-line px-3 py-1 text-xs disabled:opacity-40"
              onClick={() => goTo(step - 1)}
            >
              Back
            </button>
            <button
              ref={nextRef}
              type="button"
              className="focus-ring rounded bg-accent px-3 py-1 text-xs font-semibold text-ink"
              onClick={() => (last ? close() : goTo(step + 1))}
            >
              {last ? "Start playing" : "Next"}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
