import type { Action, PlayerView } from "@netrunner/engine";

export type Difficulty = "easy" | "normal" | "hard";

/**
 * Spec §9.1's illustrative bot contract. The actual decision-making
 * function (bot.ts's `chooseAction`) takes the full GameState too, so it
 * can do apply()-based 1-ply lookahead on its own candidate actions (spec
 * §9.3: "1-ply lookahead using apply on the bot's own candidate actions —
 * legal because the engine is pure and deterministic"). That is not
 * cheating: every read of game information still goes through
 * `view(state, side)` — see eval.ts, which only ever accepts a
 * `PlayerView`, never a raw `GameState` — and the invariance test in
 * test/no-cheat.test.ts empirically confirms mutating hidden zones never
 * changes the bot's choice. This narrower `Bot` type documents the
 * minimal, view-only contract a non-lookahead (or already-simulated)
 * caller could still satisfy.
 */
export interface Bot {
  chooseAction(view: PlayerView, actions: readonly Action[], difficulty: Difficulty): Action;
}
