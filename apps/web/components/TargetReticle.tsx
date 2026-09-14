"use client";

import { useLayoutEffect, useState } from "react";
import { useGameStore } from "../lib/store";

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * A pulsing frame over the table card that the hovered card-menu button
 * would land on (`targetPreviewId`, e.g. a Trojan's host ice). Drawn as its
 * own fixed layer above the card menu rather than as a glow on the card
 * itself: the menu is pinned to the top of the screen, right over the
 * Corp's centered servers, and dims everything under it, so a glow on the
 * card was often hidden or muted. The frame is found by measuring the
 * card's `data-table-card-id` element.
 */
export function TargetReticle() {
  const targetId = useGameStore((s) => s.targetPreviewId);
  // Red rather than the accent when the action trashes the card (an agenda installed over an asset).
  const trashes = useGameStore((s) => s.targetPreviewTrashes);
  const [box, setBox] = useState<Box | null>(null);

  useLayoutEffect(() => {
    if (!targetId) {
      setBox(null);
      return;
    }
    const measure = () => {
      const el = document.querySelector(`[data-table-card-id="${CSS.escape(targetId)}"]`);
      if (!el) return setBox(null);
      const rect = el.getBoundingClientRect();
      setBox({ left: rect.left, top: rect.top, width: rect.width, height: rect.height });
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [targetId]);

  if (!box) return null;
  return (
    <div
      className={`card-target pointer-events-none fixed z-[21] rounded-md ${trashes ? "card-target-trash" : ""}`}
      style={{ left: box.left - 3, top: box.top - 3, width: box.width + 6, height: box.height + 6 }}
      aria-hidden
    />
  );
}
