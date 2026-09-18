import type { InstanceId } from "@netrunner/engine";
import type { FocusEvent } from "react";
import { useGameStore } from "./store";

/** Shows card `id` large (`HoverZoom`): after the hover delay, or at once when `event` is keyboard focus. */
export function hoverCard(id: InstanceId, event?: FocusEvent<HTMLElement>): void {
  useGameStore.getState().setHoveredCard(id, event?.currentTarget.matches(":focus-visible") ?? false);
}

/** Stops showing card `id` large, unless another card has taken over already. */
export function unhoverCard(id: InstanceId): void {
  const store = useGameStore.getState();
  if (store.hoveredCardId === id) store.setHoveredCard(null);
}

/** Pointer and focus handlers for an element that stands for card `id`. */
export function cardHoverHandlers(id: InstanceId) {
  return {
    onMouseEnter: () => hoverCard(id),
    onMouseLeave: () => unhoverCard(id),
    onFocus: (event: FocusEvent<HTMLElement>) => hoverCard(id, event),
    onBlur: () => unhoverCard(id),
  };
}
