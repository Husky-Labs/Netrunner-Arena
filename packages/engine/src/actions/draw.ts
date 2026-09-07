import type { GameState } from "../state/game.js";
import { moveCard } from "../state/zones.js";
import type { GameEvent } from "./types.js";

/**
 * Draws up to `count` cards for the Corp (CR §8.4, §1.7.2c). If R&D cannot
 * supply a card the Corp was required to draw — the mandatory draw, or a
 * chosen "draw 1 card" basic action, both count as "required to draw" once
 * initiated — the Runner wins immediately.
 */
export function drawForCorp(state: GameState, count: number): { state: GameState; events: GameEvent[] } {
  let next = state;
  const events: GameEvent[] = [];
  for (let i = 0; i < count; i++) {
    const top = next.corp.rd[0];
    if (top === undefined) {
      next = { ...next, winner: "runner" };
      events.push({ kind: "corp-decked-out" });
      return { state: next, events };
    }
    next = moveCard(next, top, { kind: "hq" });
    events.push({ kind: "corp-drew", cardId: top });
  }
  return { state: next, events };
}

/**
 * Draws up to `count` cards for the Runner. The Runner has no mandatory
 * draw and no "decking out" loss condition (spec §5.4) — drawing from an
 * empty Stack is simply a no-op.
 */
export function drawForRunner(state: GameState, count: number): { state: GameState; events: GameEvent[] } {
  let next = state;
  const events: GameEvent[] = [];
  for (let i = 0; i < count; i++) {
    const top = next.runner.stack[0];
    if (top === undefined) break;
    next = moveCard(next, top, { kind: "grip" });
    events.push({ kind: "runner-drew", cardId: top });
  }
  return { state: next, events };
}
