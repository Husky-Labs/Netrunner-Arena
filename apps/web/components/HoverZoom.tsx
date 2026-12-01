"use client";

import { getCard, type CardCode } from "@netrunner/data";
import type { InstanceId, PlayerView } from "@netrunner/engine";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { dismissTouchZoom } from "../lib/cardHover";
import { cardKey } from "../lib/cardKey";
import { zoomDelayMs } from "../lib/hoverZoomDelay";
import { breakerStrength } from "../lib/labels";
import { useGameStore } from "../lib/store";
import { swallowNextClick } from "../lib/touch";
import { useElementSize } from "../lib/useElementSize";
import { CardKeyPanel } from "./CardKeyPanel";
import { CardView } from "./CardView";

/** Where on the screen the zoom shows. */
export type Place = "center" | "left" | "right";

const ANCHOR: Record<Place, string> = {
  center: "left-1/2 -translate-x-1/2",
  left: "left-3",
  right: "right-3",
};

/** How far above the middle of the window the centered card sits, when it fits. */
const RAISE = 150;
/** The gap it keeps from the top of the window when it doesn't. */
const GUTTER = 12;

/**
 * The hovered card, once it's been hovered long enough to show large
 * (`zoomDelayMs`): the store's `hoveredCardId` follows the pointer at once,
 * and this follows it after the delay.
 */
function useZoomedCardId(): InstanceId | null {
  const hoveredCardId = useGameStore((s) => s.hoveredCardId);
  const atOnce = useGameStore((s) => s.hoverAtOnce);
  const [zoomedId, setZoomedId] = useState<InstanceId | null>(null);
  const showing = useRef(false);
  const closedAt = useRef(0);

  useEffect(() => {
    const follow = () => {
      if (showing.current && hoveredCardId === null) closedAt.current = Date.now();
      showing.current = hoveredCardId !== null;
      setZoomedId(hoveredCardId);
    };
    const wait = zoomDelayMs({ hovered: hoveredCardId !== null, showing: showing.current, atOnce, sinceClosedMs: Date.now() - closedAt.current });
    if (wait === 0) {
      follow();
      return;
    }
    const timer = window.setTimeout(follow, wait);
    return () => window.clearTimeout(timer);
  }, [hoveredCardId, atOnce]);

  return zoomedId;
}

/**
 * Arena-style card inspection: whatever face-up card is held under the
 * pointer for a moment (or has keyboard focus, or a long press or tap on a
 * touch screen: lib/cardHover.ts) shows large and upright, with its key
 * (`CardKeyPanel`) beside it. It matters most for sideways ice and the
 * smaller board cards, which are hard to read in place. Purely visual
 * (`pointer-events-none`): acting on a card is still a click, through
 * `ActionMenu`. `place` is where on the screen it shows: "center" over the
 * table, where the eye already is (with the key under the card, over the
 * turn controls and prompts and dimming the table, when
 * `stacked`, on a phone), sitting above the middle so it leaves the
 * hand and the midline clear; or pinned to the "left"/"right" edge for
 * overlays that fill the middle themselves (`PileViewer`), with the key on
 * the side toward the table. `hiddenCardId` is a card
 * already shown large elsewhere (the one whose menu is open), so it isn't
 * shown twice. The key can be turned off (`showCardKey`: the ⚙ menu, or K),
 * which leaves the card on its own. A tip open at the same time keeps clear
 * of it (`data-hover-zoom`, `placeTip`).
 *
 * While a card is shown, ? opens the glossary at its type, unless something
 * focused has already used the key (a tip's own ?) or it's typed into a field.
 */
export function HoverZoom({
  view,
  place,
  stacked = false,
  hiddenCardId = null,
}: {
  view: PlayerView;
  place: Place;
  stacked?: boolean;
  hiddenCardId?: InstanceId | null;
}) {
  const hoveredCardId = useZoomedCardId();
  const showCardKey = useGameStore((s) => s.showCardKey);
  const reduceMotion = useReducedMotion();
  const card = hoveredCardId && hoveredCardId !== hiddenCardId ? view.cards[hoveredCardId] : undefined;
  const shown = card && card.code !== null ? card : null;
  const key = shown ? cardKey(getCard(shown.code as CardCode), breakerStrength(view, shown.id)) : null;
  const typeEntryId = key?.typeEntryId ?? null;
  const slide = place === "center" ? 0 : place === "left" ? -12 : 12;

  // Raising the card means it could run off the top, since a wordy card's key
  // is taller than the card itself, so the shift is clamped by what's on
  // screen. Measured rather than reckoned from the card's width: the key sets
  // the height whenever it's the taller of the two, and the last measurement
  // stands while the card fades out, so it doesn't jump as it goes.
  const [zoomRef, zoom] = useElementSize<HTMLDivElement>();
  const top = place === "center" ? `max(${zoom.height / 2 + GUTTER}px, calc(50% - ${RAISE}px))` : undefined;

  // A card shown large by touch stays until the next touch (lib/cardHover.ts),
  // and that touch only puts it away: it covers what's under it, so a tap
  // there shouldn't also press a button the player can't see.
  useEffect(() => {
    const onTouch = (event: PointerEvent) => {
      if (event.pointerType === "touch" && dismissTouchZoom()) swallowNextClick();
    };
    window.addEventListener("pointerdown", onTouch, true);
    return () => window.removeEventListener("pointerdown", onTouch, true);
  }, []);

  useEffect(() => {
    if (!typeEntryId) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "?" || event.defaultPrevented) return;
      if (event.target instanceof HTMLElement && event.target.closest("input, textarea, [contenteditable]")) return;
      const store = useGameStore.getState();
      if (store.glossary.open) return;
      event.preventDefault();
      store.openGlossary(typeEntryId);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [typeEntryId]);

  return (
    <>
      {/* On a phone the zoom covers most of the screen, the turn controls and
          prompts included, so it goes over them and dims what's behind. */}
      <AnimatePresence>
        {stacked && shown && (
          <motion.div
            key="dim"
            aria-hidden
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.12 }}
            className="pointer-events-none fixed inset-0 z-hover-zoom-stacked bg-black/60"
          />
        )}
      </AnimatePresence>
      <div
        className={`pointer-events-none fixed top-1/2 -translate-y-1/2 ${stacked ? "z-hover-zoom-stacked" : "z-hover-zoom"} ${ANCHOR[place]}`}
        style={{ top }}
      >
        <AnimatePresence>
          {shown && key && (
            <motion.div
              key="zoom"
              ref={zoomRef}
              data-hover-zoom={shown.id}
              initial={{ opacity: 0, x: reduceMotion ? 0 : slide, scale: reduceMotion || place !== "center" ? 1 : 0.97 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.12 }}
              className={`flex items-center gap-2 ${stacked ? "flex-col" : place === "right" ? "flex-row-reverse" : "flex-row"}`}
            >
              <div className="flex-shrink-0 rounded-lg shadow-[0_12px_40px_rgba(0,0,0,0.75)]">
                <CardView key={shown.id} card={shown} size="zoom" zoomable={false} />
              </div>
              {showCardKey && <CardKeyPanel cardKey={key} stacked={stacked} />}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </>
  );
}
