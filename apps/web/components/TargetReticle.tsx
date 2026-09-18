"use client";

import type { CSSProperties } from "react";
import { useLayoutEffect, useState } from "react";
import { targetCaption } from "../lib/labels";
import { useGameStore } from "../lib/store";
import { targetCallout, type Box } from "../lib/targetCallout";
import { CardView } from "./CardView";

function boxOf(el: Element | null): Box | null {
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
}

/**
 * The table card that the hovered card-menu button would land on
 * (`targetPreviewId`, e.g. a Trojan's host ice), marked on its own fixed
 * layer above the card menu rather than as a glow on the card itself: the
 * menu is pinned to the top of the screen, right over the Corp's centered
 * servers, and dims everything under it, so a glow on the card was often
 * hidden or muted. A card clear of the menu gets a pulsing frame. One under
 * the menu is shown beside it instead, with a caption saying where it is
 * (`targetCallout`), since a frame drawn over the menu reads as part of it.
 * Both are found by measuring the card's `data-table-card-id` element and
 * the menu's `data-card-menu`.
 */
export function TargetReticle() {
  const targetId = useGameStore((s) => s.targetPreviewId);
  // Red rather than the accent when the action trashes the card (an agenda installed over an asset).
  const trashes = useGameStore((s) => s.targetPreviewTrashes);
  const gameState = useGameStore((s) => s.gameState);
  const humanView = useGameStore((s) => s.humanView);
  const [boxes, setBoxes] = useState<{ target: Box; menu: Box | null } | null>(null);

  useLayoutEffect(() => {
    if (!targetId) {
      setBoxes(null);
      return;
    }
    const measure = () => {
      const target = boxOf(document.querySelector(`[data-table-card-id="${CSS.escape(targetId)}"]`));
      setBoxes(target ? { target, menu: boxOf(document.querySelector("[data-card-menu]")) } : null);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [targetId]);

  const view = gameState ? humanView() : null;
  const card = targetId && view ? view.cards[targetId] : undefined;
  if (!boxes || !targetId || !view || !card) return null;

  const callout = typeof window === "undefined" ? null : targetCallout(boxes.target, boxes.menu, { width: window.innerWidth, height: window.innerHeight });
  if (callout) {
    return (
      <div
        className={`pointer-events-none fixed z-target-reticle flex flex-col gap-2 rounded-lg border bg-panel/95 p-2 shadow-lg ${trashes ? "border-corp-red" : "border-accent"}`}
        style={{ left: callout.left, top: callout.top, width: callout.width, "--stage-card-w": `${callout.width - 16}px` } as CSSProperties}
        aria-hidden
      >
        <span className={`text-[11px] font-semibold leading-tight ${trashes ? "text-corp-red" : "text-accent"}`}>{targetCaption(view, targetId, trashes)}</span>
        <div className={`card-target rounded-md ${trashes ? "card-target-trash" : ""}`}>
          <CardView card={card} size="stage" zoomable={false} />
        </div>
      </div>
    );
  }

  const { target } = boxes;
  return (
    <div
      className={`card-target pointer-events-none fixed z-target-reticle rounded-md ${trashes ? "card-target-trash" : ""}`}
      style={{ left: target.left - 3, top: target.top - 3, width: target.width + 6, height: target.height + 6 }}
      aria-hidden
    />
  );
}
