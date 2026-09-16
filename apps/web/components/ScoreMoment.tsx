"use client";

import type { Side } from "@netrunner/engine";
import { useReducedMotion } from "framer-motion";
import { useEffect, useRef } from "react";
import type { RunBeat } from "../lib/runBeats";
import {
  pathLength,
  pointAlong,
  SCORE_MOMENT_MS,
  SCORE_TIMELINE as T,
  scoreMomentText,
  scrambleText,
  tracePaths,
  type TracePath,
} from "../lib/scoreMoment";
import { useGameStore } from "../lib/store";

type ScoreBeat = Extract<RunBeat, { kind: "score" }> & { id: number };

const SIDE_RGB: Record<Side, string> = { corp: "255,59,56", runner: "0,209,255" };

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  hot: boolean;
  width: number;
}

function spawnSparks(x: number, y: number, count: number): Spark[] {
  return Array.from({ length: count }, () => {
    const angle = Math.random() * Math.PI * 2;
    const speed = 4 * (0.35 + Math.random());
    return { x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 2, life: 0, max: 40 + Math.random() * 40, hot: Math.random() < 0.35, width: 1 + Math.random() * 1.5 };
  });
}

/** Strokes `path` from `from` to `to` along it. */
function strokeAlong(ctx: CanvasRenderingContext2D, path: TracePath, from: number, to: number): void {
  const start = pointAlong(path, from);
  ctx.beginPath();
  ctx.moveTo(start.x, start.y);
  path.points.forEach((point, i) => {
    if (path.distances[i]! > from && path.distances[i]! < to) ctx.lineTo(point.x, point.y);
  });
  const end = pointAlong(path, to);
  ctx.lineTo(end.x, end.y);
  ctx.stroke();
}

function Moment({ beat }: { beat: ScoreBeat }) {
  const reduceMotion = useReducedMotion() ?? false;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const pointsRef = useRef<HTMLSpanElement>(null);
  const unitRef = useRef<HTMLSpanElement>(null);
  const captionRef = useRef<HTMLSpanElement>(null);
  const text = scoreMomentText(beat);
  const rgb = SIDE_RGB[beat.side];

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    const textEl = textRef.current;
    const pointsEl = pointsRef.current;
    const unitEl = unitRef.current;
    const captionEl = captionRef.current;
    if (!canvas || !ctx || !textEl || !pointsEl || !unitEl || !captionEl) return;

    // Quieter when the opponent scores: fewer traces, dimmer, fewer sparks.
    const intensity = beat.byHuman ? 1 : 0.5;
    const color = (alpha: number) => `rgba(${rgb},${alpha})`;
    const tile = () => document.querySelector<HTMLElement>(`[data-score-anchor="${beat.side}"]`);
    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const setText = (points: string, unit: string) => {
      pointsEl.textContent = points;
      pointsEl.dataset.text = points;
      unitEl.textContent = unit;
    };

    const start = performance.now();
    let traces: TracePath[] | null = null;
    let sparks: Spark[] = [];
    let landed = false;
    let decrypted = reduceMotion;
    let lastScramble = 0;
    let frame = 0;

    const land = () => {
      landed = true;
      useGameStore.getState().landScoreBeat(beat.id);
      const el = tile();
      if (!el) return;
      const glow = [`0 0 0 0 ${color(0.9)}`, `0 0 18px 6px ${color(0.5)}`, `0 0 0 0 ${color(0)}`];
      el.animate(
        glow.map((boxShadow, i) => ({ boxShadow, ...(reduceMotion ? {} : { transform: `scale(${i === 1 ? 1.15 : 1})` }) })),
        { duration: 700, easing: "ease-out" }
      );
      if (!reduceMotion) {
        const r = el.getBoundingClientRect();
        sparks = spawnSparks(r.left + r.width / 2, r.top + r.height / 2, Math.round(24 * intensity));
      }
    };

    const glitch = (on: boolean) => {
      textEl.classList.toggle("score-glitching", on);
      if (!on) {
        pointsEl.style.transform = "";
        pointsEl.style.opacity = "";
        return;
      }
      for (const g of ["g1", "g2"]) {
        const top = Math.random() * 70;
        textEl.style.setProperty(`--${g}x`, `${(Math.random() - 0.5) * 26}px`);
        textEl.style.setProperty(`--${g}t`, `${top}%`);
        textEl.style.setProperty(`--${g}b`, `${Math.max(0, 100 - top - 10 - Math.random() * 40)}%`);
      }
      pointsEl.style.transform = `translateX(${(Math.random() - 0.5) * 10}px) skewX(${(Math.random() - 0.5) * 18}deg)`;
      pointsEl.style.opacity = Math.random() < 0.12 ? "0.15" : "1";
    };

    const drawTraces = (t: number) => {
      if (!traces) {
        const el = tile();
        const box = textEl.getBoundingClientRect();
        traces = el
          ? tracePaths(
              { x: box.left + box.width / 2, y: box.top + box.height / 2 },
              el.getBoundingClientRect(),
              beat.byHuman ? 3 : 2,
              box.height / 2 + 12
            )
          : [];
      }
      const fade = t < T.fadeOutMs ? 1 : Math.max(0, 1 - (t - T.fadeOutMs) / (SCORE_MOMENT_MS - T.fadeOutMs));
      traces.forEach((path, j) => {
        const length = pathLength(path);
        const elapsed = t - T.tracesStartMs - j * 70;
        const drawn = Math.min(1, Math.max(0, elapsed / T.traceDrawMs)) * length;
        if (drawn <= 0) return;
        ctx.shadowBlur = 0;
        ctx.lineWidth = 2;
        ctx.lineJoin = "round";
        ctx.strokeStyle = color((0.4 * intensity + 0.1) * fade);
        strokeAlong(ctx, path, 0, drawn);
        const [first] = path.points;
        ctx.fillStyle = color(0.9 * fade);
        if (first) ctx.fillRect(first.x - 3, first.y - 3, 6, 6);
        ctx.shadowBlur = 14;
        ctx.shadowColor = color(1);
        ctx.lineWidth = 3;
        if (drawn < length) {
          // The bright head, drawing the trace.
          ctx.strokeStyle = `rgba(255,255,255,${fade})`;
          strokeAlong(ctx, path, Math.max(0, drawn - 45), drawn);
          return;
        }
        // Pulses running down the finished trace into the tile.
        ctx.strokeStyle = color(fade);
        for (let q = 0; q < 2; q++) {
          const at = (((elapsed - T.traceDrawMs) / 520 + q * 0.5) % 1) * length;
          strokeAlong(ctx, path, Math.max(0, at - 55), at);
        }
        const end = path.points[path.points.length - 1]!;
        ctx.beginPath();
        ctx.arc(end.x, end.y, 4, 0, Math.PI * 2);
        ctx.fillStyle = color(fade);
        ctx.fill();
      });
    };

    const drawSparks = () => {
      sparks = sparks.filter((spark) => spark.life < spark.max);
      for (const spark of sparks) {
        spark.life++;
        spark.vx *= 0.95;
        spark.vy = spark.vy * 0.95 + 0.18;
        spark.x += spark.vx;
        spark.y += spark.vy;
        if (Math.random() < 0.08) continue; // a flicker, like an arc
        const alpha = 1 - spark.life / spark.max;
        ctx.strokeStyle = spark.hot ? `rgba(255,255,255,${alpha})` : color(alpha);
        ctx.lineWidth = spark.width;
        ctx.lineCap = "round";
        ctx.shadowBlur = 8;
        ctx.shadowColor = color(1);
        ctx.beginPath();
        ctx.moveTo(spark.x - spark.vx * 2.2, spark.y - spark.vy * 2.2);
        ctx.lineTo(spark.x, spark.y);
        ctx.stroke();
      }
    };

    const step = (now: number) => {
      const t = now - start;
      if (!landed && t >= T.landsMs) land();
      const opacity = t < T.fadeOutMs ? 1 : Math.max(0, 1 - (t - T.fadeOutMs) / (SCORE_MOMENT_MS - T.fadeOutMs));
      textEl.style.opacity = String(opacity);
      captionEl.style.opacity = decrypted ? String(opacity) : "0";

      if (!reduceMotion) {
        if (t < T.decryptMs) {
          if (now - lastScramble > 45) {
            lastScramble = now;
            const progress = t / T.decryptMs;
            setText(scrambleText(text.points, progress, 0.45, 0.65), scrambleText(text.unit, progress, 0.1, 1));
          }
        } else if (!decrypted) {
          decrypted = true;
          setText(text.points, text.unit);
        }
        glitch(t < T.glitchInMs || (t >= T.glitchOutMs && t < T.glitchOutMs + T.glitchOutLengthMs));

        ctx.globalCompositeOperation = "source-over";
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.globalCompositeOperation = "lighter";
        if (t >= T.tracesStartMs) drawTraces(t);
        drawSparks();
      }
      if (t < SCORE_MOMENT_MS) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
    };
  }, [beat, reduceMotion, rgb, text.points, text.unit]);

  return (
    <>
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-hidden />
      <div
        ref={textRef}
        aria-hidden
        className="absolute left-1/2 top-[45%] flex -translate-x-1/2 -translate-y-1/2 flex-col items-center whitespace-nowrap font-black leading-none"
        style={{
          opacity: 0,
          color: `rgb(${rgb})`,
          fontSize: "clamp(56px, 9vw, 120px)",
          letterSpacing: "-0.04em",
          textShadow: `0 0 24px rgba(${rgb},0.8), 0 0 60px rgba(${rgb},0.5)`,
        }}
      >
        <span ref={pointsRef} className="score-points relative" data-text={text.points}>
          {text.points}
        </span>
        <span ref={unitRef} className="font-bold uppercase" style={{ fontSize: "0.16em", letterSpacing: "0.3em", marginTop: "0.2em" }}>
          {text.unit}
        </span>
        <span
          ref={captionRef}
          className="mt-3 rounded-full border border-line bg-panel/95 px-3 py-1 text-xs font-normal tracking-normal text-[#e7e9ee] transition-opacity duration-300"
          style={{ opacity: 0, textShadow: "none" }}
        >
          {text.caption}
        </span>
      </div>
    </>
  );
}

/**
 * Agenda points landing in a score area, for the Corp scoring or the Runner
 * stealing, by either player. The "+2" glitches in mid-table in the scorer's
 * color while it decrypts from scrambled glyphs, then circuit traces carry it
 * to that player's Agenda tile, which pulses and takes the points
 * (`landScoreBeat`: until then the readout leaves them out). Quieter for the
 * opponent's points than for yours. It plays the store's score beats, which
 * share the run-outcome queue, so the AI's turn and the game-over screen wait
 * for it and a steal follows its stolen card. It takes no clicks; Escape
 * skips it, as it does a run outcome. Reduced motion keeps the text, the
 * timing and the tile's glow, and drops the glitch, decrypt and traces.
 */
export function ScoreMoment() {
  const head = useGameStore((s) => s.runBeats[0]);
  const beat = head?.kind === "score" ? head : null;
  return (
    <div className="pointer-events-none fixed inset-0 z-[55]">
      {beat && <Moment key={beat.id} beat={beat} />}
      {/* Always there, so screen readers announce the caption when it arrives. */}
      <div role="status" className="sr-only">
        {beat ? scoreMomentText(beat).caption : ""}
      </div>
    </div>
  );
}
