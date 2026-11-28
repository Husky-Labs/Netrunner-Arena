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
 * the middle of the tunnel, and lifted above everything under the table
 * (`--bottom-reserve`) so they don't cover your readout or hand. On a
 * compact table (a phone held upright) that strip holds the side panel and
 * the breakers, so a single toast sits at the top of the tunnel instead,
 * under the run's header.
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

export function toastPlacement(runOpen: boolean, compact = false): ToastPlacement | null {
  if (!runOpen) return null;
  if (compact) return { className: "top-[calc(var(--top-band,0px)_+_4.5rem)] left-3", slideFrom: -24, maxVisible: 1 };
  return { className: "bottom-[calc(var(--bottom-reserve,0px)_+_0.75rem)] left-3", slideFrom: -24, maxVisible: 2 };
}
