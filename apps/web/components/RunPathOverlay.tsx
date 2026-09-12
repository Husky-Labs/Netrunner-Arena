"use client";

import type { ServerId } from "@netrunner/engine";
import { useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";

interface Point {
  x: number;
  y: number;
}

function centerOf(el: Element): Point {
  const rect = el.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

/**
 * A simple SVG connector from the Runner to the server currently under
 * attack, while a run is active — brief: "visually connect the Runner to
 * the targeted server. Highlight the run path." Not physics-accurate: a
 * single curve between the two elements' live screen positions (viewport
 * coordinates via `getBoundingClientRect`, so this needs no knowledge of
 * the scrollable board column's own coordinate space — just `fixed`
 * positioning over everything). Recomputed on resize/scroll and polled at a
 * low rate to catch layout shifts that aren't a scroll or resize event
 * (e.g. a card mounting/animating elsewhere on the board) — deliberately
 * simple for Phase 1 rather than a per-element ResizeObserver.
 */
export function RunPathOverlay({ attackedServer }: { attackedServer: ServerId | null }) {
  const reduceMotion = useReducedMotion();
  const [path, setPath] = useState<{ from: Point; to: Point } | null>(null);

  useEffect(() => {
    if (!attackedServer) {
      setPath(null);
      return;
    }

    const recompute = () => {
      const runnerEl = document.querySelector('[data-run-anchor="runner"]');
      const serverEl = document.querySelector(`[data-server-id="${attackedServer}"]`);
      if (!runnerEl || !serverEl) {
        setPath(null);
        return;
      }
      setPath({ from: centerOf(runnerEl), to: centerOf(serverEl) });
    };

    recompute();
    const board = document.querySelector("[data-board-scroll]");
    window.addEventListener("resize", recompute);
    board?.addEventListener("scroll", recompute);
    const interval = window.setInterval(recompute, 400);
    return () => {
      window.removeEventListener("resize", recompute);
      board?.removeEventListener("scroll", recompute);
      window.clearInterval(interval);
    };
  }, [attackedServer]);

  if (!path) return null;

  const midX = (path.from.x + path.to.x) / 2;
  const midY = Math.min(path.from.y, path.to.y) - 40;
  const d = `M ${path.from.x} ${path.from.y} Q ${midX} ${midY} ${path.to.x} ${path.to.y}`;

  return (
    <svg className="pointer-events-none fixed inset-0 z-10 h-full w-full" aria-hidden>
      <path
        d={d}
        fill="none"
        stroke="#00d1ff"
        strokeWidth={2}
        strokeOpacity={0.55}
        strokeLinecap="round"
        strokeDasharray="6 6"
        className={reduceMotion ? undefined : "run-path-pulse"}
      />
    </svg>
  );
}
