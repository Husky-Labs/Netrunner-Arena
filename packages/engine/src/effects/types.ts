import type { Side } from "../state/side.js";

/** Conditions are data too — evaluated against state, no closures (spec §7.2). */
export type Condition =
  | { kind: "clicksRemaining"; side: Side; atLeast: number }
  | { kind: "runnerTagged" }
  | { kind: "runnerCreditsAtMost"; amount: number }
  | { kind: "hqNonEmpty" }
  | { kind: "archivesFaceDownNonEmpty" }
  | { kind: "not"; condition: Condition };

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
  | { kind: "loseClicks"; side: Side; amount: number }
  | { kind: "giveTag"; amount: number }
  | { kind: "removeTag"; amount: number }
  | { kind: "modifyMaxHandSize"; side: Side; amount: number }
  /**
   * Picks uniformly at random among eligible installed Runner cards and
   * trashes one (no-op if none are eligible). A stopgap for "may trash 1
   * installed X" text until real target-selection prompts exist for
   * corp-side choices — see docs/RULES_QUESTIONS.md ("target selection is
   * randomized, not chosen").
   */
  | { kind: "trashRandomInstalledRunnerCard"; cardType?: "program" | "hardware" | "resource" }
  /** Same "random stand-in for a real choice" caveat as trashRandomInstalledRunnerCard. */
  | { kind: "moveRandomCardArchivesToHQ" }
  | { kind: "sequence"; effects: readonly Effect[] }
  | { kind: "ifThen"; condition: Condition; then: Effect; else?: Effect };
