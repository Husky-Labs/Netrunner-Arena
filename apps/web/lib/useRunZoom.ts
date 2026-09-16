"use client";

import type { ServerId } from "@netrunner/engine";
import { useLayoutEffect, useRef } from "react";
import { runZoomFor, ZOOM_EASING, ZOOM_MS, zoomKeyframes, zoomTarget, type Box } from "./runZoom";

function boxOf(el: Element): Box {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height };
}

/** The smallest box around several. */
function union(boxes: Box[]): Box {
  const left = Math.min(...boxes.map((b) => b.left));
  const top = Math.min(...boxes.map((b) => b.top));
  const right = Math.max(...boxes.map((b) => b.left + b.width));
  const bottom = Math.max(...boxes.map((b) => b.top + b.height));
  return { left, top, width: right - left, height: bottom - top };
}

/**
 * Zooms the table's halves (every `[data-run-zoom]` element inside
 * `[data-run-table]`) into the attacked server as the run scene opens, and
 * back out when it closes (`lib/runZoom.ts`). Nothing moves under reduced
 * motion.
 */
export function useRunZoom(open: boolean, serverId: ServerId | null): void {
  const animations = useRef<Animation[]>([]);

  useLayoutEffect(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
    const table = document.querySelector("[data-run-table]");
    if (!open || !serverId || !table || reduce) return;
    const tile = table.querySelector(`[data-server-id="${serverId}"]`);
    const halves = [...table.querySelectorAll("[data-run-zoom]")] as HTMLElement[];
    if (!tile || halves.length === 0) return;

    for (const animation of animations.current) animation.cancel();
    const halvesBox = union(halves.map(boxOf));
    const zoom = runZoomFor(boxOf(tile), zoomTarget(boxOf(table), halvesBox), halvesBox);
    const running = halves.map((el) => {
      const { transformOrigin, keyframes } = zoomKeyframes(zoom, boxOf(el));
      el.style.transformOrigin = transformOrigin;
      return el.animate(keyframes, { duration: ZOOM_MS, easing: ZOOM_EASING, fill: "forwards" });
    });
    animations.current = running;

    return () => {
      for (const animation of running) {
        animation.reverse();
        animation.onfinish = () => {
          animation.cancel();
          if (animations.current === running) animations.current = [];
        };
      }
    };
  }, [open, serverId]);
}
