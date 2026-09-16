/** Hover a card this long before `HoverZoom` shows it large, so sweeping the pointer across the table doesn't flash cards up. */
export const ZOOM_OPEN_DELAY_MS = 600;
/** Moving onto another card within this long of a zoom closing shows the next one at once. */
export const ZOOM_REOPEN_WINDOW_MS = 300;

/**
 * How long to wait before the zoom follows the hovered card (0: at once).
 * Only opening a zoom from nothing waits: leaving a card closes it at once,
 * moving from one shown card to the next (or back onto one just left)
 * switches at once, and keyboard focus (`atOnce`) opens it at once, as tips do.
 */
export function zoomDelayMs({
  hovered,
  showing,
  atOnce,
  sinceClosedMs,
}: {
  /** Whether a card is hovered now. */
  hovered: boolean;
  /** Whether a zoom is up now. */
  showing: boolean;
  atOnce: boolean;
  /** How long since the last zoom closed. */
  sinceClosedMs: number;
}): number {
  if (!hovered || showing || atOnce || sinceClosedMs < ZOOM_REOPEN_WINDOW_MS) return 0;
  return ZOOM_OPEN_DELAY_MS;
}
