"use client";

import type { PlayerView } from "@netrunner/engine";
import { useEffect, useRef, type ReactNode } from "react";
import { promptChoosesFromPile } from "../lib/actionMatch";
import { faceDownHeading, pileContents, pileHeading, type DiscardPile } from "../lib/piles";
import { useGameStore } from "../lib/store";
import { CardGrid, CardGridOverlay } from "./CardPicker";
import { CardView } from "./CardView";
import { HoverZoom } from "./HoverZoom";

const FOCUSABLE = "button, [href], input, select, textarea, [tabindex]";

function closeViewer() {
  useGameStore.getState().setOpenPile(null);
}

function SectionLabel({ children }: { children: ReactNode }) {
  return <h3 className="text-[11px] font-semibold uppercase tracking-wide text-fg-muted">{children}</h3>;
}

/**
 * A read-only look through a discard pile (issue #65), opened from the pile
 * itself (`DiscardPileButton`): every card in the Heap, or in Archives,
 * newest first, drawn from the viewer's own `PlayerView`. Archives' face-down
 * cards are a separate group, readable for the Corp and card backs for the
 * Runner, exactly as `view()` redacts them.
 *
 * A modal dialog above the table, the prompt bar and run results. Focus stays
 * inside it, and Close, Escape or a click on the backdrop closes it, putting
 * focus back on the pile. It never stands in for a prompt: a pile a prompt is
 * choosing from doesn't open it, and it closes itself when a new prompt comes
 * up for the viewer or one starts choosing from this pile. The table's
 * `HoverZoom` sits below it, so it brings its own.
 */
export function PileViewer({ view, pile, zoomEdge }: { view: PlayerView; pile: DiscardPile; zoomEdge: "left" | "right" }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const { faceUp, faceDown } = pileContents(view, pile);

  const ownPrompt = view.pendingPrompt?.player === view.viewer ? view.pendingPrompt : null;
  const promptAtOpen = useRef(ownPrompt);
  const choosingFromPile = promptChoosesFromPile(view, pile);
  useEffect(() => {
    if (ownPrompt !== promptAtOpen.current || choosingFromPile) closeViewer();
  }, [ownPrompt, choosingFromPile]);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        // Captured and stopped here, so it doesn't also dismiss a run result underneath.
        event.stopPropagation();
        closeViewer();
        return;
      }
      const dialog = dialogRef.current;
      if (event.key !== "Tab" || !dialog) return;
      const items = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.tabIndex >= 0 && !el.matches(":disabled"));
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (!first || !last) {
        event.preventDefault();
      } else if (!dialog.contains(active)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      document.querySelector<HTMLElement>(`[data-pile="${pile}"] button`)?.focus({ preventScroll: true });
      // A card under the pointer as the grid goes never gets its mouseleave, and focusing the pile's top card shows it.
      useGameStore.getState().setHoveredCard(null);
    };
  }, [pile]);

  const grouped = faceUp.length > 0 && faceDown.length > 0;

  return (
    <>
      <CardGridOverlay
        heading={pileHeading(view, pile)}
        detail="Most recently discarded first."
        layer="z-pile-viewer"
        onDismiss={closeViewer}
        dialogRef={dialogRef}
        controls={
          <button
            ref={closeRef}
            type="button"
            className="focus-ring flex-shrink-0 rounded border border-accent/60 px-3 py-1.5 text-xs text-accent hover:bg-accent/10"
            onClick={closeViewer}
          >
            Close
          </button>
        }
      >
        {faceUp.length === 0 && faceDown.length === 0 && <p className="text-xs text-fg-muted">Empty.</p>}
        {grouped && <SectionLabel>Face up · {faceUp.length}</SectionLabel>}
        {faceUp.length > 0 && (
          <CardGrid>
            {faceUp.map((card) => (
              <CardView key={card.id} card={card} />
            ))}
          </CardGrid>
        )}
        {faceDown.length > 0 && (
          <>
            <SectionLabel>{faceDownHeading(view, faceDown.length)}</SectionLabel>
            <CardGrid>
              {faceDown.map((card) => (
                <CardView key={card.id} card={card} />
              ))}
            </CardGrid>
          </>
        )}
      </CardGridOverlay>
      <div className="pointer-events-none fixed inset-0 z-pile-viewer-zoom">
        <HoverZoom view={view} place={zoomEdge} />
      </div>
    </>
  );
}
