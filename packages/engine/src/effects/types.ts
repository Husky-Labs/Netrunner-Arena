import type { Side } from "../state/side.js";

/**
 * Effects are data, not closures (spec §7.2) — the engine interprets them.
 * This is the working vocabulary for M5; extend it as real card text needs
 * a new primitive, rather than speculatively building every kind the spec
 * table mentions up front.
 */
export type Effect =
  | { kind: "endTheRun" }
  | { kind: "gainCredits"; side: Side; amount: number }
  | { kind: "loseCredits"; side: Side; amount: number }
  | { kind: "netDamage"; amount: number }
  | { kind: "meatDamage"; amount: number }
  | { kind: "drawCards"; side: Side; amount: number }
  | { kind: "gainClicks"; side: Side; amount: number }
  | { kind: "sequence"; effects: readonly Effect[] };
