import type { InstanceId } from "@netrunner/engine";
import type { FocusEvent, PointerEvent } from "react";
import { useGameStore } from "./store";
import { touchPress } from "./touch";

/**
 * Shows card `id` large (`HoverZoom`): after the hover delay, or at once when
 * `event` is keyboard focus. Focus from a click or a tap doesn't: the pointer
 * already hovers, and on a touch screen a tapped button keeps focus, so the
 * card would stay up after its menu closed.
 */
export function hoverCard(id: InstanceId, event?: FocusEvent<HTMLElement>): void {
  if (event && !event.currentTarget.matches(":focus-visible")) return;
  useGameStore.getState().setHoveredCard(id, event !== undefined);
}

/** Stops showing card `id` large, unless another card has taken over already. */
export function unhoverCard(id: InstanceId): void {
  const store = useGameStore.getState();
  if (store.hoveredCardId === id) store.setHoveredCard(null);
}

/**
 * On a phone a card is shown large by touch instead (`touchZoomHandlers`),
 * at once, and stays until the next touch anywhere (`dismissTouchZoom`, which
 * `HoverZoom` calls). A tap on the card already shown is the touch that put it
 * away, so it doesn't bring it straight back.
 */
let touchZoomedId: InstanceId | null = null;
let dismissedByThisTouch: InstanceId | null = null;

function touchZoom(id: InstanceId): void {
  if (dismissedByThisTouch === id) return;
  touchZoomedId = id;
  useGameStore.getState().setHoveredCard(id, true);
}

/** Puts away a card shown large by touch, saying whether one was. Called as any touch begins. */
export function dismissTouchZoom(): boolean {
  const was = touchZoomedId;
  dismissedByThisTouch = was;
  if (was) unhoverCard(was);
  touchZoomedId = null;
  return was !== null;
}

/** Pointer and touch handlers for an element that stands for card `id`. A touch doesn't hover: a long press shows it large, and so does a tap with `tapZooms` (for something that isn't a button). */
export function cardPointerHandlers(id: InstanceId, tapZooms = false) {
  return {
    ...touchPress(() => touchZoom(id), tapZooms ? () => touchZoom(id) : undefined),
    onPointerEnter: (event: PointerEvent) => {
      if (event.pointerType !== "touch") hoverCard(id);
    },
    onPointerLeave: (event: PointerEvent) => {
      if (event.pointerType !== "touch") unhoverCard(id);
    },
  };
}

/** `cardPointerHandlers`, plus focus showing the card large too. */
export function cardHoverHandlers(id: InstanceId, tapZooms = false) {
  return {
    ...cardPointerHandlers(id, tapZooms),
    onFocus: (event: FocusEvent<HTMLElement>) => hoverCard(id, event),
    onBlur: () => unhoverCard(id),
  };
}
