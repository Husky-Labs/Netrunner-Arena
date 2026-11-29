"use client";

import { getCard, type CardCode } from "@netrunner/data";
import { motion, useReducedMotion } from "framer-motion";
import { useState, type ReactNode } from "react";
import { AGENDA_POINTS_TO_WIN } from "@netrunner/engine";
import { EXAMPLE_ADVANCEMENTS, EXAMPLE_CARDS, printedCost, type ExampleId } from "../lib/firstGame";
import { BASE_CLICKS } from "../lib/glossary";
import { cardImageUrl } from "./CardView";

/**
 * The illustration beside a step of How to play: a few starter-deck cards
 * acting out what the step's text says, one frame at a time (`frame`, whose
 * caption is in `lib/firstGame.ts`). Decorative: the caption carries the
 * meaning, so this is hidden from screen readers.
 */
export function HowToPlayExample({ example, frame }: { example: ExampleId; frame: number }) {
  return (
    <div aria-hidden className="relative h-[200px] w-full overflow-hidden rounded-md border border-line bg-ink/80 sm:h-[240px]">
      {example === "goal" && <GoalExample frame={frame} />}
      {example === "turn" && <TurnExample frame={frame} />}
      {example === "corp" && <CorpExample frame={frame} />}
      {example === "runner" && <RunnerExample frame={frame} />}
      {example === "app" && <AppExample frame={frame} />}
    </div>
  );
}

function useEase() {
  const reduce = useReducedMotion();
  return { duration: reduce ? 0 : 0.35, ease: "easeOut" } as const;
}

/** A card face, or its back, at `width` px; a text card if the image doesn't load. */
function MiniCard({ code, width, faceDown = false, className = "" }: { code?: CardCode; width: number; faceDown?: boolean; className?: string }) {
  const [failed, setFailed] = useState(false);
  const style = { width, height: Math.round(width * 1.396) };
  if (faceDown || !code) {
    return (
      <div
        style={style}
        className={`flex items-center justify-center rounded border border-line bg-[repeating-linear-gradient(45deg,#1a2030,#1a2030_6px,#141924_6px,#141924_12px)] text-[7px] tracking-widest text-fg-faint ${className}`}
      >
        NETRUNNER
      </div>
    );
  }
  const title = getCard(code).title;
  return failed ? (
    <div
      style={style}
      className={`flex items-center justify-center rounded border border-line bg-panel p-1 text-center text-[9px] font-semibold text-fg-muted ${className}`}
    >
      {title}
    </div>
  ) : (
    <img src={cardImageUrl(code)} alt="" style={style} onError={() => setFailed(true)} className={`rounded object-cover ${className}`} />
  );
}

/** A horizontal track of points toward 7, filled to `points`. */
function ScoreTrack({ label, points, tone }: { label: string; points: number; tone: "corp" | "runner" }) {
  const fill = tone === "corp" ? "bg-corp-red" : "bg-runner-blue";
  return (
    <div className="flex items-center gap-2">
      <span className={`w-14 text-right text-[10px] font-semibold uppercase tracking-wider ${tone === "corp" ? "text-corp-red" : "text-runner-blue"}`}>
        {label}
      </span>
      <div className="flex gap-1">
        {Array.from({ length: AGENDA_POINTS_TO_WIN }, (_, i) => (
          <span key={i} className={`h-3 w-4 rounded-sm border border-line transition-colors duration-300 ${i < points ? fill : "bg-black/30"}`} />
        ))}
      </div>
      <span className="w-8 text-[11px] tabular-nums text-fg-soft">
        {points}/{AGENDA_POINTS_TO_WIN}
      </span>
    </div>
  );
}

function GoalExample({ frame }: { frame: number }) {
  const ease = useEase();
  const agenda = getCard(EXAMPLE_CARDS.agenda);
  const worth = agenda.typeCode === "agenda" ? agenda.agendaPoints : 0;
  const corp = frame === 2 ? AGENDA_POINTS_TO_WIN : worth;
  const runner = frame >= 1 ? worth : 0;
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3">
      <motion.div animate={{ y: frame === 1 ? 12 : frame === 0 ? -12 : 0, scale: frame === 2 ? 0.9 : 1 }} transition={ease}>
        <MiniCard code={EXAMPLE_CARDS.agenda} width={84} className={frame === 2 ? "opacity-50" : ""} />
      </motion.div>
      <div className="flex flex-col gap-1.5">
        <ScoreTrack label="Corp" points={corp} tone="corp" />
        <ScoreTrack label="Runner" points={runner} tone="runner" />
      </div>
      {frame === 2 && <span className="text-xs font-bold uppercase tracking-[0.2em] text-accent">Corp wins</span>}
    </div>
  );
}

function TurnExample({ frame }: { frame: number }) {
  const ease = useEase();
  const spent = Math.min(frame, BASE_CLICKS.runner);
  const credits = 5 + (frame >= 1 ? 1 : 0) - (frame >= 2 ? printedCost(EXAMPLE_CARDS.breaker) : 0);
  const hand = 5 + (frame >= 3 ? 1 : 0) - (frame >= 2 ? 1 : 0);
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 px-3">
      <div className="flex items-center gap-1.5">
        {Array.from({ length: BASE_CLICKS.runner }, (_, i) => (
          <motion.span
            key={i}
            animate={{ scale: i === spent - 1 ? [1, 1.4, 1] : 1, opacity: i < spent ? 0.25 : 1 }}
            transition={ease}
            className="h-4 w-4 rounded-full border-2 border-runner-blue bg-runner-blue/60"
          />
        ))}
        <span className="ml-2 text-[11px] text-fg-muted">{BASE_CLICKS.runner - spent} clicks left</span>
      </div>
      <div className="flex items-end gap-4">
        <Stat label="Credits" value={credits} />
        <Stat label="Hand" value={hand} />
        <motion.div animate={{ opacity: frame >= 2 ? 1 : 0, y: frame >= 2 ? 0 : 16 }} transition={ease}>
          <MiniCard code={EXAMPLE_CARDS.breaker} width={56} />
        </motion.div>
      </div>
      <span className={`h-4 text-[11px] font-semibold uppercase tracking-wider ${frame >= 5 ? "text-corp-red" : "text-runner-blue"}`}>
        {frame === 4 ? "Run!" : frame >= 5 ? "Corp's turn" : ""}
      </span>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col items-center rounded border border-line bg-black/30 px-2.5 py-1">
      <span className="text-base font-bold tabular-nums text-fg">{value}</span>
      <span className="text-[9px] uppercase tracking-wider text-fg-muted">{label}</span>
    </div>
  );
}

/** One server column: a label on top, then ice (sideways, outermost first), then the root card. */
function ServerColumn({ label, ice, root }: { label: string; ice: ReactNode; root: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <span className="text-[9px] uppercase tracking-wider text-fg-muted">{label}</span>
      {root}
      <div className="flex h-[60px] items-center">{ice}</div>
    </div>
  );
}

function CorpExample({ frame }: { frame: number }) {
  const ease = useEase();
  const scoreFrame = EXAMPLE_ADVANCEMENTS + 2;
  const counters = Math.max(0, Math.min(frame - 1, EXAMPLE_ADVANCEMENTS));
  const scored = frame >= scoreFrame;
  return (
    <div className="flex h-full items-center justify-center gap-6">
      <ServerColumn label="HQ" root={<MiniCard faceDown width={44} />} ice={null} />
      <ServerColumn label="R&D" root={<MiniCard faceDown width={44} />} ice={null} />
      <ServerColumn
        label="Remote 1"
        root={
          <motion.div className="relative" animate={{ opacity: 1, scale: scored ? 1.08 : 1 }} initial={{ opacity: 0 }} transition={ease}>
            <MiniCard code={EXAMPLE_CARDS.agenda} faceDown={!scored} width={58} className={scored ? "ring-2 ring-accent" : ""} />
            {counters > 0 && !scored && (
              <motion.span
                key={counters}
                initial={{ scale: 1.6 }}
                animate={{ scale: 1 }}
                transition={ease}
                className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-accent text-xs font-bold text-ink"
              >
                {counters}
              </motion.span>
            )}
          </motion.div>
        }
        ice={
          <motion.div animate={{ opacity: frame >= 1 ? 1 : 0, y: frame >= 1 ? 0 : 12 }} transition={ease}>
            <div className="rotate-90">
              <MiniCard faceDown width={42} />
            </div>
          </motion.div>
        }
      />
    </div>
  );
}

function RunnerExample({ frame }: { frame: number }) {
  const ease = useEase();
  // The Runner's marker: at the start of the run, stopped at the ice, then through to HQ.
  const markerTop = frame === 0 ? 176 : frame <= 2 ? 146 : 72;
  const stolen = frame >= 4;
  const agenda = getCard(EXAMPLE_CARDS.agenda);
  return (
    <div className="relative mx-auto h-full w-[280px]">
      <div className="absolute left-1/2 top-1/2 h-[200px] w-[280px] -translate-x-1/2 -translate-y-1/2">
        <div className="absolute left-1 top-[46px] flex flex-col items-center gap-1">
          <MiniCard code={EXAMPLE_CARDS.breaker} width={50} className={frame === 2 ? "shadow-[0_0_12px_rgba(0,209,255,0.9)] ring-2 ring-runner-blue" : ""} />
          <span className="text-[9px] uppercase tracking-wider text-fg-muted">Your rig</span>
        </div>
        <span className="absolute left-1/2 top-0 -translate-x-1/2 text-[9px] uppercase tracking-wider text-fg-muted">HQ</span>
        <div className="absolute left-1/2 top-[14px] -translate-x-1/2">
          <MiniCard code={EXAMPLE_CARDS.agenda} faceDown={frame < 3} width={46} className={stolen ? "ring-2 ring-runner-blue" : ""} />
        </div>
        <div className={`absolute left-1/2 top-[96px] -translate-x-1/2 rotate-90 rounded ${frame === 1 ? "ring-2 ring-corp-red" : ""}`}>
          <MiniCard code={EXAMPLE_CARDS.ice} width={38} />
        </div>
        {(frame === 1 || frame === 2) && (
          <span className={`absolute left-[178px] top-[114px] text-[10px] font-semibold ${frame === 1 ? "text-corp-red" : "text-runner-blue line-through"}`}>
            End the run
          </span>
        )}
        <motion.div
          animate={{ top: markerTop }}
          transition={{ ...ease, duration: ease.duration * 2 }}
          className="absolute left-1/2 -ml-3 h-6 w-6 rounded-full border-2 border-runner-blue bg-runner-blue/40 shadow-[0_0_12px_rgba(0,209,255,0.8)]"
        />
        {stolen && (
          <span className="absolute right-0 top-[30px] rounded bg-runner-blue/20 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-runner-blue">
            Stolen +{agenda.typeCode === "agenda" ? agenda.agendaPoints : 0}
          </span>
        )}
      </div>
    </div>
  );
}

function AppExample({ frame }: { frame: number }) {
  const ease = useEase();
  const event = getCard(EXAMPLE_CARDS.event);
  const played = frame >= 2;
  return (
    <div className="relative flex h-full flex-col items-center justify-end pb-3">
      {frame === 1 && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={ease}
          className="absolute top-3 flex flex-col gap-1 rounded-md border border-line bg-panel p-2 text-[11px] shadow-lg"
        >
          <span className="font-semibold text-fg">{event.title}</span>
          <span className="rounded bg-accent px-2 py-0.5 font-semibold text-ink">Play · 1 click, {printedCost(EXAMPLE_CARDS.event)} credits</span>
        </motion.div>
      )}
      {played && <span className="absolute top-6 text-sm font-bold text-accent">Credits 5 → 9</span>}
      <div className="flex items-end">
        <MiniCard faceDown width={56} className="-mr-3 -rotate-6 opacity-60" />
        <motion.div animate={{ y: played ? -90 : frame === 1 ? -14 : 0, opacity: played ? 0 : 1 }} transition={ease} className="z-[1]">
          <MiniCard code={EXAMPLE_CARDS.event} width={64} className="shadow-[0_0_14px_rgba(224,167,46,0.9)] ring-2 ring-accent" />
        </motion.div>
        <MiniCard faceDown width={56} className="-ml-3 rotate-6 opacity-60" />
      </div>
    </div>
  );
}
