"use client";

import { getCard, type CardCode } from "@netrunner/data";
import type { PlayerView, ServerId } from "@netrunner/engine";
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { serverLabel } from "../lib/labels";
import { accessOutcomeText, runResultText, type AccessedCard, type RunBeat } from "../lib/runBeats";
import { useGameStore } from "../lib/store";
import { CardView } from "./CardView";

interface Offset {
  x: number;
  y: number;
}

/** Where the element matching `selector` sits relative to the middle of the window, where the stage draws its cards. */
function offsetFromCenter(selector: string): Offset | null {
  const el = document.querySelector(selector);
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  return { x: rect.left + rect.width / 2 - window.innerWidth / 2, y: rect.top + rect.height / 2 - window.innerHeight / 2 };
}

/** Where an accessed card goes once its moment is over. */
function destinationSelector(card: AccessedCard, serverId: ServerId): string | null {
  switch (card.outcome.kind) {
    case "stolen":
      return '[data-run-anchor="runner"]';
    case "trashed":
      return '[data-server-id="archives"]';
    case "left":
    case "steal-prevented":
      return `[data-server-id="${serverId}"]`;
    case "deciding":
      return null;
  }
}

const STAMP_TONE: Record<string, string> = {
  stolen: "border-accent text-accent",
  trashed: "border-corp-red text-corp-red",
  "steal-prevented": "border-[#9aa3b8] text-[#c3c9d6]",
};

function AccessedCardView({
  view,
  card,
  serverId,
  size,
  reduceMotion,
}: {
  view: PlayerView;
  card: AccessedCard;
  serverId: ServerId;
  size: "stage" | "hand";
  reduceMotion: boolean;
}) {
  // Measured once, as the card appears: it flies in from the server and out
  // to wherever it ended up.
  const [path] = useState(() => {
    const to = destinationSelector(card, serverId);
    return { from: offsetFromCenter(`[data-server-id="${serverId}"]`), to: to ? offsetFromCenter(to) : null };
  });
  const base = view.cards[card.cardId];
  if (!base) return null;
  const { stamp, caption } = accessOutcomeText(card.outcome, serverId);
  const title = card.code ? getCard(card.code).title : "Unknown card";

  return (
    <motion.div
      className="flex flex-col items-center gap-2"
      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.3, rotateY: 90, x: path.from?.x ?? 0, y: path.from?.y ?? 0 }}
      animate={{ opacity: 1, scale: 1, rotateY: 0, x: 0, y: 0 }}
      exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.3, x: path.to?.x ?? 0, y: path.to?.y ?? 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.4, ease: "easeOut" }}
    >
      <div className="relative rounded-lg shadow-[0_16px_50px_rgba(0,0,0,0.8)]">
        <CardView card={{ ...base, code: card.code }} size={size} zoomable={false} />
        {stamp && (
          <motion.span
            className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 -rotate-12 whitespace-nowrap rounded border-2 bg-ink/85 px-3 py-1 text-lg font-black uppercase tracking-widest ${STAMP_TONE[card.outcome.kind]}`}
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 1.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: reduceMotion ? 0 : 0.2, delay: reduceMotion ? 0 : 0.4, ease: "easeOut" }}
          >
            {stamp}
          </motion.span>
        )}
      </div>
      <span className="rounded-full border border-line bg-panel/95 px-3 py-1 text-center text-xs text-[#e7e9ee]">
        <span className="font-semibold">{title}</span> · {caption}
      </span>
    </motion.div>
  );
}

function AccessBeatView({ view, beat, reduceMotion }: { view: PlayerView; beat: Extract<RunBeat, { kind: "access" }>; reduceMotion: boolean }) {
  return (
    <>
      <motion.span
        className="rounded-full border border-accent/60 bg-panel/95 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-accent"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: reduceMotion ? 0 : 0.2 }}
      >
        Accessed from {serverLabel(beat.serverId)}
      </motion.span>
      <div className="flex flex-wrap items-start justify-center gap-6 [perspective:1200px]">
        {beat.cards.map((card, index) => (
          // Keyed by position too: an access can reach the same card twice.
          <AccessedCardView
            key={`${card.cardId}-${index}`}
            view={view}
            card={card}
            serverId={beat.serverId}
            size={beat.cards.length > 2 ? "hand" : "stage"}
            reduceMotion={reduceMotion}
          />
        ))}
      </div>
    </>
  );
}

const RESULT_TONE = {
  successful: { text: "text-success", rule: "via-success/80" },
  failed: { text: "text-corp-red", rule: "via-corp-red/80" },
  "jacked-out": { text: "text-[#c3c9d6]", rule: "via-[#c3c9d6]/60" },
} as const;

function ResultBannerView({ view, beat, reduceMotion }: { view: PlayerView; beat: Extract<RunBeat, { kind: "result" }>; reduceMotion: boolean }) {
  const iceCode = beat.endedBy ? view.cards[beat.endedBy]?.code : null;
  const { headline, detail } = runResultText(beat, iceCode ? getCard(iceCode as CardCode).title : null);
  const tone = RESULT_TONE[beat.outcome];
  const rule = (
    <motion.div
      className={`h-px w-2/3 bg-gradient-to-r from-transparent ${tone.rule} to-transparent`}
      initial={{ scaleX: reduceMotion ? 1 : 0 }}
      animate={{ scaleX: 1 }}
      transition={{ duration: reduceMotion ? 0 : 0.35, ease: "easeOut" }}
    />
  );

  return (
    <motion.div
      className="flex w-full flex-col items-center gap-2 bg-gradient-to-r from-transparent via-ink/90 to-transparent py-6"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.25 }}
    >
      {rule}
      <motion.span
        className={`text-3xl font-black uppercase tracking-[0.2em] ${tone.text}`}
        initial={{ scale: reduceMotion ? 1 : 1.25 }}
        animate={{ scale: 1 }}
        transition={{ duration: reduceMotion ? 0 : 0.3, ease: "easeOut" }}
      >
        {headline}
      </motion.span>
      <span className="text-sm text-[#c3c9d6]">{detail}</span>
      {rule}
    </motion.div>
  );
}

/**
 * One beat on screen. Only the accessed cards and the Dismiss button take
 * clicks: the result banner spans the table's width, so it lets clicks
 * through to the servers under it, and so does everything while the beat
 * fades out, so a Run button under a fading headline works at once.
 */
function BeatFrame({
  clickable,
  onAdvance,
  onHold,
  onRelease,
  reduceMotion,
  children,
}: {
  clickable: boolean;
  onAdvance: () => void;
  onHold: () => void;
  onRelease: () => void;
  reduceMotion: boolean;
  children: ReactNode;
}) {
  const isPresent = useIsPresent();
  const catchesClicks = isPresent ? "pointer-events-auto" : "pointer-events-none";
  // Where the pointer came in. A beat appearing under a resting pointer isn't
  // a deliberate hover, so only moving from there holds it.
  const entry = useRef<{ x: number; y: number } | null>(null);
  return (
    // React's pointer events follow the children that take the pointer (the cards, Dismiss), not this click-through box.
    <div
      className="pointer-events-none flex w-full flex-col items-center gap-3"
      onPointerEnter={(event) => {
        entry.current = { x: event.clientX, y: event.clientY };
      }}
      onPointerMove={(event) => {
        if (entry.current?.x === event.clientX && entry.current.y === event.clientY) return;
        entry.current = null;
        onHold();
      }}
      onPointerLeave={() => {
        entry.current = null;
        onRelease();
      }}
    >
      <div role="status" className={`flex w-full flex-col items-center gap-3 ${clickable ? "" : "pointer-events-none"}`}>
        <div className={clickable ? `${catchesClicks} flex cursor-pointer flex-col items-center gap-3` : "contents"} onClick={clickable ? onAdvance : undefined}>
          {children}
        </div>
      </div>
      <motion.button
        type="button"
        className={`focus-ring rounded-full border border-line bg-panel/90 px-3 py-1 text-[11px] text-[#9aa3b8] hover:border-accent ${catchesClicks}`}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: reduceMotion ? 0 : 0.2 }}
        onClick={(event) => {
          event.stopPropagation();
          onAdvance();
        }}
      >
        Dismiss
      </motion.button>
    </div>
  );
}

/**
 * The outcome of a run, shown in the middle of the table: each batch of
 * accessed cards flies out of the server with a stamp saying what became of
 * it, then a banner says whether the run succeeded. Plays the store's
 * `runBeats` queue one beat at a time. Cards the human accessed on their own
 * run stay until clicked, dismissed with the button or Escape, or the human
 * takes another action. Everything else times out on its own: the AI's
 * accessed cards hold while the pointer is moved over them, for up to
 * `RUN_BEAT_MAX_HOLD_MS` in all, result banners don't, and the cards,
 * Dismiss or Escape move on sooner. Reduced motion drops the
 * animation, not the timing. The rest of the table stays usable throughout.
 */
export function RunResult({ view }: { view: PlayerView }) {
  const head = useGameStore((s) => s.runBeats[0] ?? null);
  const advance = useGameStore((s) => s.advanceRunBeat);
  const pause = useGameStore((s) => s.pauseRunBeat);
  const resume = useGameStore((s) => s.resumeRunBeat);
  const reduceMotion = useReducedMotion() ?? false;

  useEffect(() => {
    if (!head) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") advance();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [head, advance]);

  return (
    <div className="pointer-events-none fixed inset-0 z-[70] flex items-center justify-center">
      <AnimatePresence mode="wait">
        {head && (
          <BeatFrame
            key={head.id}
            clickable={head.kind === "access"}
            onAdvance={advance}
            onHold={() => pause(head.id)}
            onRelease={() => resume(head.id)}
            reduceMotion={reduceMotion}
          >
            {head.kind === "access" ? (
              <AccessBeatView view={view} beat={head} reduceMotion={reduceMotion} />
            ) : (
              <ResultBannerView view={view} beat={head} reduceMotion={reduceMotion} />
            )}
          </BeatFrame>
        )}
      </AnimatePresence>
    </div>
  );
}
