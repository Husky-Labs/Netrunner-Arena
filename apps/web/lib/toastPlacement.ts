/**
 * Where the toast stack sits (`Toasts`).
 *
 * Normally the right edge just below the midline, over the column the own
 * half keeps clear for the piles and turn controls. A run scene puts its own
 * side panel exactly there — the ice's subroutines, each breaker and its
 * break buttons — so toasts drawn over it covered what the player needed to
 * read at the very moment an encounter began (#114). During a run they move
 * to the bottom-left: clear of that panel, of the scene's footer buttons
 * (right-aligned) and of the gates, which stand toward the middle of the
 * tunnel, and lifted above the hand's band (`--hand-visible`) so they don't
 * cover your readout or hand.
 */
export interface ToastPlacement {
  /** Tailwind classes pinning the stack to its corner. */
  className: string;
  /** Which way a toast slides in from, in px: outward, toward the edge it's pinned to. */
  slideFrom: number;
  /**
   * How many of the newest toasts to show. A busy AI turn produces a burst of
   * events, and an unbounded stack grows over the piles and turn controls.
   * During a run the stack also has less room: it grows upward out of the
   * strip between the hand and the foot of the tunnel's front gate, and a
   * third toast reaches into that gate.
   */
  maxVisible: number;
}

export function toastPlacement(runOpen: boolean): ToastPlacement {
  return runOpen
    ? { className: "bottom-[calc(var(--hand-visible,0px)_+_0.75rem)] left-3", slideFrom: -24, maxVisible: 2 }
    : { className: "right-3 top-1/2", slideFrom: 24, maxVisible: 3 };
}
