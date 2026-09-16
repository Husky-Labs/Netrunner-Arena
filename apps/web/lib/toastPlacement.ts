/**
 * Where the toast stack sits (`Toasts`), or null when it isn't drawn.
 *
 * Toasts only show during a run. The rest of the time the AI's moves are
 * captioned mid-table one at a time (`AiReveal`) and recapped when its turn
 * ends (`TurnRecap`), and a stack of toasts beside them was only noise; they
 * are still announced to screen readers. During a run they sit at the
 * bottom-left: clear of the run scene's side panel at the right edge (the
 * ice's subroutines, each breaker and its break buttons, #114), of the
 * scene's footer buttons (right-aligned) and of the gates, which stand toward
 * the middle of the tunnel, and lifted above the hand's band
 * (`--hand-visible`) so they don't cover your readout or hand.
 */
export interface ToastPlacement {
  /** Tailwind classes pinning the stack to its corner. */
  className: string;
  /** Which way a toast slides in from, in px: outward, toward the edge it's pinned to. */
  slideFrom: number;
  /**
   * How many of the newest toasts to show. The stack grows upward out of the
   * strip between the hand and the foot of the tunnel's front gate, and a
   * third toast reaches into that gate.
   */
  maxVisible: number;
}

export function toastPlacement(runOpen: boolean): ToastPlacement | null {
  return runOpen ? { className: "bottom-[calc(var(--hand-visible,0px)_+_0.75rem)] left-3", slideFrom: -24, maxVisible: 2 } : null;
}
