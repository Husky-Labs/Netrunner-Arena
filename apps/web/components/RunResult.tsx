"use client";

import { getCard, type CardCode } from "@netrunner/data";
import type { PlayerView, ServerId } from "@netrunner/engine";
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { serverLabel } from "../lib/labels";
import { accessDamageText, accessedCardFace, accessOutcomeText, runResultText, type AccessedCard, type RunBeat } from "../lib/runBeats";
import { asideCardLayout, runBeatPlacement } from "../lib/runBeats";
import { useGameStore } from "../lib/store";
import { CardView } from "./CardView";
import type { CSSProperties } from "react";

interface Offset {
  x: number;
  y: number;
}

/**
 * Where the element matching `selector` sits relative to the middle of the
 * window, where the stage draws its cards. Measured on the table at rest:
 * around a run the table is zoomed into the server (`lib/useRunZoom.ts`), and
 * it's back at rest by the time a card flies home.
 */
function offsetFromCenter(selector: string): Offset | null {
  const el = document.querySelector(selector);
  if (!el) return null;
  // An important inline style outranks the zoom's animation for the moment it takes to measure.
  const zoomed = el.closest<HTMLElement>("[data-run-zoom]");
  zoomed?.style.setProperty("transform", "none", "important");
  const rect = el.getBoundingClientRect();
  zoomed?.style.removeProperty("transform");
  return { x: rect.left + rect.width / 2 - window.innerWidth / 2, y: rect.top + rect.height / 2 - window.innerHeight / 2 };
}

/** Where an accessed card goes once its moment is over. */
function destinationSelector(card: AccessedCard, serverId: ServerId): string | null {
  switch (card.outcome.kind) {
    case "stolen":
      return '[data-score-anchor="runner"]';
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
  "steal-prevented": "border-fg-muted text-fg-soft",
};

function AccessedCardView({
  view,
  card,
  serverId,
  size,
  asideWidthRem,
  reduceMotion,
}: {
  view: PlayerView;
  card: AccessedCard;
  serverId: ServerId;
  size: "stage" | "hand";
  /** The card's width when its beat is set aside at the table's edge, where it's drawn small and doesn't fly; null mid-table. */
  asideWidthRem: number | null;
  reduceMotion: boolean;
}) {
  // Measured once, as the card appears: it flies in from the server and out
  // to wherever it ended up.
  const [path] = useState(() => {
    const to = destinationSelector(card, serverId);
    return { from: offsetFromCenter(`[data-server-id="${serverId}"]`), to: to ? offsetFromCenter(to) : null };
  });
  const face = accessedCardFace(view, card, serverId);
  const { stamp, caption } = accessOutcomeText(card.outcome, serverId);
  const title = card.code ? getCard(card.code).title : "Unknown card";
  const damage = card.damage ? accessDamageText(card.damage) : null;
  const aside = asideWidthRem !== null;
  // The flight path is measured from the middle of the window, so a card set aside slides in from the edge instead.
  const slide = { opacity: 0, x: -24 };

  return (
    <motion.div
      className={`flex flex-col items-center ${aside ? "gap-1" : "gap-2"}`}
      initial={reduceMotion ? { opacity: 0 } : aside ? slide : { opacity: 0, scale: 0.3, rotateY: 90, x: path.from?.x ?? 0, y: path.from?.y ?? 0 }}
      animate={{ opacity: 1, scale: 1, rotateY: 0, x: 0, y: 0 }}
      exit={reduceMotion ? { opacity: 0 } : aside ? slide : { opacity: 0, scale: 0.3, x: path.to?.x ?? 0, y: path.to?.y ?? 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.4, ease: "easeOut" }}
    >
      <div
        className="relative rounded-lg shadow-[0_16px_50px_rgba(0,0,0,0.8)]"
        // Set aside, the hand size is narrowed to fit the column.
        style={aside ? ({ "--hand-card-w": `${asideWidthRem}rem` } as CSSProperties) : undefined}
      >
        <CardView card={face} size={aside ? "hand" : size} zoomable={false} showRezState={false} />
        {stamp && (
          <motion.span
            className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 -rotate-12 whitespace-nowrap rounded bg-ink/85 font-black uppercase ${
              aside ? "border px-1.5 py-0.5 text-[10px] tracking-wide" : "border-2 px-3 py-1 text-lg tracking-widest"
            } ${STAMP_TONE[card.outcome.kind]}`}
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 1.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: reduceMotion ? 0 : 0.2, delay: reduceMotion ? 0 : 0.4, ease: "easeOut" }}
          >
            {stamp}
          </motion.span>
        )}
      </div>
      {aside ? (
        <span
          className="rounded-md border border-line bg-panel/95 px-1.5 py-1 text-center text-[10px] leading-snug text-fg"
          style={{ width: `${asideWidthRem}rem` }}
        >
          <span className="block font-semibold">{title}</span>
          {caption}
          {damage && <span className="block text-corp-red">{damage}</span>}
        </span>
      ) : (
        <div className="flex flex-col items-center gap-1">
          <span className="rounded-full border border-line bg-panel/95 px-3 py-1 text-center text-xs text-fg">
            <span className="font-semibold">{title}</span> · {caption}
          </span>
          {damage && (
            <span className="rounded-full border border-corp-red/60 bg-panel/95 px-3 py-1 text-center text-xs font-semibold text-corp-red">{damage}</span>
          )}
        </div>
      )}
    </motion.div>
  );
}

const ASIDE_COLUMNS = { 1: "grid-cols-1", 2: "grid-cols-2", 3: "grid-cols-3" } as const;

function AccessBeatView({
  view,
  beat,
  aside,
  reduceMotion,
}: {
  view: PlayerView;
  beat: Extract<RunBeat, { kind: "access" }>;
  aside: boolean;
  reduceMotion: boolean;
}) {
  const asideLayout = aside ? asideCardLayout(beat.cards.length) : null;
  const cards = beat.cards.map((card, index) => (
    // Keyed by position too: an access can reach the same card twice.
    <AccessedCardView
      key={`${card.cardId}-${index}`}
      view={view}
      card={card}
      serverId={beat.serverId}
      size={beat.cards.length > 2 ? "hand" : "stage"}
      asideWidthRem={asideLayout?.cardWidthRem ?? null}
      reduceMotion={reduceMotion}
    />
  ));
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
      {asideLayout ? (
        <div className={`grid items-start gap-2 ${ASIDE_COLUMNS[asideLayout.columns]}`}>{cards}</div>
      ) : (
        <div className="flex flex-wrap items-start justify-center gap-6 [perspective:1200px]">{cards}</div>
      )}
    </>
  );
}

const RESULT_TONE = {
  successful: { text: "text-success", rule: "via-success/80" },
  failed: { text: "text-corp-red", rule: "via-corp-red/80" },
  "jacked-out": { text: "text-fg-soft", rule: "via-fg-soft/60" },
} as const;

function ResultBannerView({
  view,
  beat,
  aside,
  reduceMotion,
}: {
  view: PlayerView;
  beat: Extract<RunBeat, { kind: "result" }>;
  aside: boolean;
  reduceMotion: boolean;
}) {
  const iceCode = beat.endedBy ? view.cards[beat.endedBy]?.code : null;
  const { headline, detail } = runResultText(beat, iceCode ? getCard(iceCode as CardCode).title : null);
  const tone = RESULT_TONE[beat.outcome];
  const fade = { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: reduceMotion ? 0 : 0.25 } };

  // Set aside, the banner is a small panel rather than a band across the table.
  if (aside) {
    return (
      <motion.div className="flex flex-col items-center gap-1 rounded-lg border border-line bg-panel/95 px-3 py-2 text-center" {...fade}>
        <span className={`text-sm font-black uppercase tracking-[0.15em] ${tone.text}`}>{headline}</span>
        <span className="text-[11px] text-fg-soft">{detail}</span>
      </motion.div>
    );
  }

  const rule = (
    <motion.div
      className={`h-px w-2/3 bg-gradient-to-r from-transparent ${tone.rule} to-transparent`}
      initial={{ scaleX: reduceMotion ? 1 : 0 }}
      animate={{ scaleX: 1 }}
      transition={{ duration: reduceMotion ? 0 : 0.35, ease: "easeOut" }}
    />
  );

  return (
    <motion.div className="flex w-full flex-col items-center gap-2 bg-gradient-to-r from-transparent via-ink/90 to-transparent py-6" {...fade}>
      {rule}
      <motion.span
        className={`px-3 text-center text-2xl font-black uppercase tracking-[0.12em] sm:text-3xl sm:tracking-[0.2em] ${tone.text}`}
        initial={{ scale: reduceMotion ? 1 : 1.25 }}
        animate={{ scale: 1 }}
        transition={{ duration: reduceMotion ? 0 : 0.3, ease: "easeOut" }}
      >
        {headline}
      </motion.span>
      <span className="px-4 text-center text-sm text-fg-soft">{detail}</span>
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
        <div
          className={clickable ? `${catchesClicks} flex cursor-pointer flex-col items-center gap-3` : "contents"}
          onClick={clickable ? onAdvance : undefined}
        >
          {children}
        </div>
      </div>
      <motion.button
        type="button"
        className={`focus-ring rounded-full border border-line bg-panel/90 px-3 py-1 text-[11px] text-fg-muted hover:border-accent ${catchesClicks}`}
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
 * Where each place sits. Set aside is the table's left edge (`Toasts` have
 * the right), above `AccessPanel`'s dim and `AiReveal` but under
 * `CardPicker`, `Toasts`, `HoverZoom` and `PromptBar`.
 */
const STAGE_CLASS = {
  center: "pointer-events-none fixed inset-0 z-run-result flex items-center justify-center",
  aside: "pointer-events-none fixed inset-y-0 left-3 z-run-result-aside flex max-w-[15rem] items-center",
} as const;

/**
 * The outcome of a run, in one of `RunResult`'s places: each batch of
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
function BeatStage({ view, placement }: { view: PlayerView; placement: "center" | "aside" }) {
  const head = useGameStore((s) => s.runBeats[0] ?? null);
  const advance = useGameStore((s) => s.advanceRunBeat);
  const pause = useGameStore((s) => s.pauseRunBeat);
  const resume = useGameStore((s) => s.resumeRunBeat);
  const reduceMotion = useReducedMotion() ?? false;
  const shown = runBeatPlacement(view) === placement;

  useEffect(() => {
    if (!head || !shown) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") advance();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [head, shown, advance]);

  return (
    <div className={STAGE_CLASS[placement]}>
      <AnimatePresence mode="wait">
        {/* A score is `ScoreMoment`'s to show; it only shares the queue. */}
        {head && shown && head.kind !== "score" && (
          <BeatFrame
            key={head.id}
            clickable={head.kind === "access"}
            onAdvance={advance}
            onHold={() => pause(head.id)}
            onRelease={() => resume(head.id)}
            reduceMotion={reduceMotion}
          >
            {head.kind === "access" ? (
              <AccessBeatView view={view} beat={head} aside={placement === "aside"} reduceMotion={reduceMotion} />
            ) : (
              <ResultBannerView view={view} beat={head} aside={placement === "aside"} reduceMotion={reduceMotion} />
            )}
          </BeatFrame>
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * Run outcomes, mid-table, or set aside in a compact column at the table's
 * left edge while the human has a decision up (`runBeatPlacement`). On a
 * multi-card access the last card's beat is still up when the next card's
 * trash decision or a prompt opens; set aside, it stays readable without
 * covering the decision. Each place animates its own beats, so a beat that
 * leaves one place fades out there instead of jumping across the table.
 */
export function RunResult({ view }: { view: PlayerView }) {
  return (
    <>
      <BeatStage view={view} placement="center" />
      <BeatStage view={view} placement="aside" />
    </>
  );
}
