import { apply, nextRandom, view, type Action, type ApplyResult, type GameState, type RngState, type Side } from "@netrunner/engine";
import { evaluatorFor } from "./eval.js";
import type { Difficulty } from "./types.js";

export type { Difficulty } from "./types.js";
export type { Bot } from "./types.js";

const SCORE_EPSILON = 1e-6;
/** Spec §9.1: "hard cap 2s then fall back to the greedy choice." Scoring stops early past this and just keeps the best candidate found so far. */
const HARD_CAP_MS = 2000;

/** An extra term a side's policy adds to one candidate's score, given that candidate already applied — for payoffs a 1-ply evaluation can't see, like a run's. */
export type ScoreBonus = (action: Action, result: ApplyResult) => number;

/**
 * Scores one candidate action via 1-ply lookahead (spec §9.3): apply it to
 * the real state (legitimate — it's the bot's own action, and the engine is
 * pure/deterministic), then evaluate the *redacted* view of the result.
 * This is the entire "don't cheat" boundary: nothing here ever reads a raw
 * `GameState` field for scoring purposes, only `view(...)` output.
 */
function scoreAction(state: GameState, side: Side, action: Action, difficulty: Difficulty, bonus: ScoreBonus | undefined): number {
  const result = apply(state, action);
  // Defensive (spec §9.1: "a bot returning an illegal action is a crash, not
  // a warning") — legalActions() should never hand us something apply()
  // rejects, but score it as a hard reject rather than throwing here so a
  // single bad candidate can't crash the whole decision.
  if (result.error) return -Infinity;
  const nextView = view(result.state, side);
  const score = evaluatorFor(side, difficulty)(nextView, side);
  return bonus ? score + bonus(action, result) : score;
}

/**
 * Chooses the best-scoring action, breaking near-ties with the bot's own
 * seeded RNG (kept separate from the game's RNG per spec §9.1, so replays
 * stay stable regardless of how the bot happens to break a tie). With
 * `mistakeRate`, that share of decisions takes the next-best actions
 * instead, when there are any.
 */
export function chooseAction(
  state: GameState,
  side: Side,
  actions: readonly Action[],
  difficulty: Difficulty,
  botRng: RngState,
  bonus?: ScoreBonus,
  mistakeRate = 0
): { action: Action; botRng: RngState } {
  if (actions.length === 0) throw new Error("chooseAction: no legal actions to choose from");
  if (actions.length === 1) return { action: actions[0]!, botRng };

  const deadline = Date.now() + HARD_CAP_MS;
  let bestScore = -Infinity;
  const scored: { action: Action; score: number }[] = [];
  for (const action of actions) {
    if (Date.now() > deadline) break; // fall back to the greedy choice found so far
    const score = scoreAction(state, side, action, difficulty, bonus);
    if (score > bestScore) bestScore = score;
    scored.push({ action, score });
  }
  let best = scored.filter((s) => s.score >= bestScore - SCORE_EPSILON);
  if (mistakeRate > 0) {
    const mistake = nextRandom(botRng);
    botRng = mistake.state;
    const worse = scored.filter((s) => s.score > -Infinity && s.score < bestScore - SCORE_EPSILON);
    if (mistake.value < mistakeRate && worse.length > 0) {
      const nextBest = Math.max(...worse.map((s) => s.score));
      best = worse.filter((s) => s.score >= nextBest - SCORE_EPSILON);
    }
  }

  const draw = nextRandom(botRng);
  const index = Math.floor(draw.value * best.length);
  return { action: best[Math.min(index, best.length - 1)]!.action, botRng: draw.state };
}
