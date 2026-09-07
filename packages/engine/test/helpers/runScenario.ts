import { apply } from "../../src/actions/apply.js";
import type { GameState } from "../../src/state/game.js";
import { newGame } from "../../src/state/game.js";
import type { InstanceId, ServerId } from "../../src/state/ids.js";
import { putInHand, testSetup } from "./testGame.js";

/** Fast-forwards through the Corp's action phase (and any discard) with plain credit clicks, landing on the Runner's turn. */
export function fastForwardToRunnerTurn(state: GameState): GameState {
  let s = state;
  while (s.turn.activePlayer === "corp") {
    if (s.pendingPrompt) {
      s = apply(s, { type: "resolve-prompt", optionId: s.pendingPrompt.options[0] as string }).state;
      continue;
    }
    const result = apply(s, { type: "click-credit" });
    if (result.error) throw new Error(`fastForwardToRunnerTurn stuck: ${result.error.message}`);
    s = result.state;
  }
  return s;
}

/**
 * Builds a fresh game with two named pieces of ice installed in a single new
 * remote (outermost last), an icebreaker installed in the Runner's rig, and
 * play handed to the Runner with 20 credits each side (plenty for rezzing
 * and breaking — this is a mechanics scenario, not an economy test).
 */
export function buildIceScenario(iceCodesInnermostFirst: string[], breakerCode: string) {
  let state: GameState = newGame(testSetup());
  state = { ...state, corp: { ...state.corp, credits: 20 } };

  const iceIds: InstanceId[] = [];
  let remoteId: ServerId | null = null;
  for (const code of iceCodesInnermostFirst) {
    const placed = putInHand(state, "corp", code);
    state = placed.state;
    const destination = remoteId ? { serverId: remoteId } : { newRemote: true as const };
    const installed = apply(state, { type: "click-install", cardId: placed.cardId, destination });
    if (installed.error) throw new Error(`scenario setup failed installing ${code}: ${installed.error.message}`);
    state = installed.state;
    iceIds.push(placed.cardId);
    remoteId = Object.keys(state.corp.servers).find((id) => id.startsWith("remote-")) as ServerId;
  }

  state = fastForwardToRunnerTurn(state);
  state = { ...state, runner: { ...state.runner, credits: 20 } };
  const breakerPlaced = putInHand(state, "runner", breakerCode);
  const breakerInstalled = apply(breakerPlaced.state, { type: "click-install", cardId: breakerPlaced.cardId });
  if (breakerInstalled.error) throw new Error(`scenario setup failed installing breaker: ${breakerInstalled.error.message}`);
  state = breakerInstalled.state;

  return { state, iceIds, remoteId: remoteId!, breakerId: breakerPlaced.cardId };
}
