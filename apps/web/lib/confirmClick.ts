/**
 * The timing of a two-click confirmation (End Turn's). The first press asks
 * for confirmation. A second press only counts once the confirm has been up
 * for `CONFIRM_ARMING_MS`, so a double-click can't ask and confirm at once;
 * until then it's ignored. Left alone, the confirmation lapses after
 * `CONFIRM_TIMEOUT_MS` from the first press.
 *
 * Times are milliseconds on one clock (`performance.now()` in the app).
 */

/** How long a second press is ignored after the first: a typical double-click window. */
export const CONFIRM_ARMING_MS = 500;
/** How long, from the first press, the confirm waits for its second press. */
export const CONFIRM_TIMEOUT_MS = 3000;

/** When the confirmation was asked for, or null when none is waiting. */
export type PendingConfirm = { askedAt: number } | null;

/** `arming`: the confirm is up but won't take a press yet. `armed`: the next press confirms. */
export type ConfirmPhase = "idle" | "arming" | "armed";

export function confirmPhase(pending: PendingConfirm, now: number): ConfirmPhase {
  if (pending === null) return "idle";
  const elapsed = now - pending.askedAt;
  if (elapsed >= CONFIRM_TIMEOUT_MS) return "idle";
  return elapsed < CONFIRM_ARMING_MS ? "arming" : "armed";
}

/** A press: asks for confirmation when idle, is ignored while arming, confirms when armed. */
export function pressConfirm(pending: PendingConfirm, now: number): { pending: PendingConfirm; confirmed: boolean } {
  switch (confirmPhase(pending, now)) {
    case "idle":
      return { pending: { askedAt: now }, confirmed: false };
    case "arming":
      return { pending, confirmed: false };
    case "armed":
      return { pending: null, confirmed: true };
  }
}

/** Milliseconds until `confirmPhase` next changes on its own, or null when it won't (idle). */
export function msUntilConfirmPhaseChange(pending: PendingConfirm, now: number): number | null {
  const phase = confirmPhase(pending, now);
  if (pending === null || phase === "idle") return null;
  const changesAt = pending.askedAt + (phase === "arming" ? CONFIRM_ARMING_MS : CONFIRM_TIMEOUT_MS);
  return Math.max(0, changesAt - now);
}
