/**
 * The jack-in sequence: the menu's four-beat transition into the table
 * (`HomeScreen`, and the `.home.jacking` rules in app/globals.css).
 *
 * The animation is CSS; the only thing timed here is when the game actually
 * starts. The handoff lands after the status lines have settled on black, so
 * the table replaces a screen that is already covered rather than cutting in
 * mid-beat.
 */

/** The full sequence, from the button firing to the table taking over. */
export const JACK_IN_HANDOFF_MS = 1250;

/**
 * With reduced motion the sequence is a short fade to black (globals.css
 * turns the rest off), so the wait shortens to match — otherwise the player
 * would sit through an animation they've asked not to see.
 */
export const JACK_IN_REDUCED_HANDOFF_MS = 260;

export function jackInHandoffMs(reduceMotion: boolean): number {
  return reduceMotion ? JACK_IN_REDUCED_HANDOFF_MS : JACK_IN_HANDOFF_MS;
}

/** Whether this browser is set to reduce motion. False where `matchMedia` isn't available (SSR, older test environments). */
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
