import { chooseGameAction, type Difficulty } from "@netrunner/ai";
import { apply, decidingSide, isEffectPrompt, legalActions, serialize, view, type Action, type GameState, type Side } from "@netrunner/engine";
import type { ChoseEvent, LogEvent } from "./logEvent";
import type { BotRngs } from "./savedGame";
import type { AiStep, GameStore, LogEntry } from "./storeTypes";

// Pure helpers for the store: the AI's moves, the rewind point, and log entries.

/**
 * Computes the AI's turn(s) to completion — i.e. until it's the human's turn
 * to decide, or the game ends — as a sequence of individually-resolved
 * steps rather than one jump to the final state. Every candidate decision
 * here is sub-millisecond in practice (see packages/ai/src/sim.ts
 * benchmarks: 200 games in ~6s), so computing the whole sequence up front
 * never blocks the UI noticeably; only *revealing* the steps is paced (see
 * `schedulePlayback`).
 */
export function computeAiSteps(state: GameState, humanSide: Side, difficulty: Difficulty, botRngs: BotRngs): { steps: AiStep[]; botRngs: BotRngs } {
  let current = state;
  let rngs = botRngs;
  const steps: AiStep[] = [];
  const MAX_STEPS = 2000;
  for (let i = 0; i < MAX_STEPS && current.winner === null; i++) {
    const side = decidingSide(current);
    if (side === humanSide) break;
    const actions = legalActions(current, side);
    if (actions.length === 0) break; // defensive: should never happen (spec §9.1)
    const botRng = side === "corp" ? rngs.corp : rngs.runner;
    const choice = chooseGameAction(current, side, actions, difficulty, botRng);
    rngs = side === "corp" ? { ...rngs, corp: choice.botRng } : { ...rngs, runner: choice.botRng };
    const result = apply(current, choice.action);
    if (result.error) break; // a bot returning an illegal action is a bug, not something to paper over here
    current = result.state;
    steps.push({ action: choice.action, state: current, events: result.events, botRngs: rngs });
  }
  return { steps, botRngs: rngs };
}

/**
 * Re-pins the rewind snapshot when going from `before` to `after` begins one
 * of the human's turns; otherwise changes nothing. Rewinding to the start of
 * the AI's turn would only let the human watch that turn again, and its
 * playback would have to be restarted. `botRngs` are the bots' RNGs at
 * `after`, and `logLength` is the log's length once `after` is showing.
 */
export function turnStartPin(before: GameState, after: GameState, humanSide: Side, botRngs: BotRngs, logLength: number): Partial<GameStore> {
  // The Corp's first turn begins when the last mulligan is answered, with no new turn number.
  const mulligansEnded = before.pendingPrompt?.kind === "mulligan" && after.pendingPrompt?.kind !== "mulligan";
  const turnBegan = after.turn.turnNumber !== before.turn.turnNumber || mulligansEnded;
  if (!turnBegan || after.turn.activePlayer !== humanSide) return {};
  return { turnStartSnapshot: serialize(after), turnStartBotRngs: botRngs, logLengthAtSnapshot: logLength };
}

/**
 * Stamps each event with the turn it happened in and who was acting, starting
 * from the state before the action. A batch that runs past the end of a turn
 * (the last click, End Turn) moves on at its `turn-begins` event, rather than
 * stamping everything with the turn the batch finished in.
 */
export function toLogEntries(before: GameState, events: readonly LogEvent[], elapsedMs: number): LogEntry[] {
  let turnNumber = before.turn.turnNumber;
  let side = decidingSide(before);
  return events.map((event) => {
    if (event.kind === "turn-begins") {
      if (typeof event.turnNumber === "number") turnNumber = event.turnNumber;
      if (event.side === "corp" || event.side === "runner") side = event.side;
    }
    return { event, turnNumber, side, elapsedMs };
  });
}

/**
 * What the AI picked when it answered a choice. Resolving the prompt leaves
 * no event naming the option (Wildcat Strike's "of the Corp's choice" just
 * moves credits), so without this the human never learns what was chosen.
 */
export function aiChoiceEvent(before: GameState, action: Action): ChoseEvent | null {
  if (action.type !== "resolve-prompt" || !before.pendingPrompt) return null;
  // The labels as the other side (the human) sees them: a card the AI chose from its own hidden hand stays "a card".
  const prompt = view(before, before.pendingPrompt.player === "corp" ? "runner" : "corp").pendingPrompt!;
  if (!isEffectPrompt(prompt) || !isEffectPrompt(before.pendingPrompt)) return null;
  // That view names a card from the AI's hidden hand by its place, not its id, so match the option by position.
  const index = before.pendingPrompt.options.findIndex((o) => o.id === action.optionId);
  const option = prompt.options[index];
  if (!option) return null;
  // The source by its own id, which the log can name once the card is public, rather than by a place in HQ.
  const source = before.pendingPrompt.source;
  return { kind: "chose", side: prompt.player, label: option.label, ...(source ? { cardId: source } : {}) };
}

/** "2 clicks left" when the AI's move from `before` to `after` spent a click of its turn; "last click" when it spent the last, whether or not that ended the turn. */
export function clicksLeftDetail(before: GameState, after: GameState): string | null {
  const side = before.turn.activePlayer;
  if (decidingSide(before) !== side || before[side].clicks === 0) return null;
  const left = after.turn.activePlayer === side ? after[side].clicks : 0;
  if (left >= before[side].clicks) return null;
  return left === 0 ? "last click" : `${left} click${left === 1 ? "" : "s"} left`;
}

/**
 * Whether the human just started a run on a server with no ice. Its first
 * stop is Movement, whose only choice is jacking out before the server, so
 * the human's run goes straight on to approach it. The engine and the bots
 * still stop there.
 */
export function startsIcelessRun(before: GameState, after: GameState, humanSide: Side): boolean {
  const run = after.run;
  return (
    humanSide === "runner" &&
    before.run === null &&
    run !== null &&
    run.phase === "movement" &&
    after.corp.servers[run.attackedServer]?.ice.length === 0 &&
    after.pendingPrompt === null &&
    decidingSide(after) === "runner"
  );
}
