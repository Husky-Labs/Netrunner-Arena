import { apply } from "../../src/actions/apply.js";
import type { GameState } from "../../src/state/game.js";
import { newGame } from "../../src/state/game.js";
import type { InstanceId, ServerId } from "../../src/state/ids.js";
import { putInHand, testSetup } from "./testGame.js";

/** Fast-forwards through the Corp's action phase (and any discard) with plain credit clicks, landing on the Runner's turn. */
/**
 * Answers an `access-order` prompt (CR §7.3.4) with the first candidate — the
 * order a breach took before it started asking (#81) — so a test about
 * something else keeps the sequence it was written for. A no-op when nothing
 * is being asked.
 */
export function accessInRootOrder(state: GameState): GameState {
  if (state.pendingPrompt?.kind !== "access-order") return state;
  const first = (state.pendingPrompt.options as readonly { id: string }[])[0]!.id;
  const result = apply(state, { type: "resolve-prompt", optionId: first });
  if (result.error) throw new Error(result.error.message);
  return result.state;
}

export function fastForwardToRunnerTurn(state: GameState): GameState {
  let s = state;
  while (s.turn.activePlayer === "corp") {
    if (s.pendingPrompt) {
      // "Done" where the prompt has one (trash nothing, choose nothing); otherwise the first option.
      const ids = s.pendingPrompt.options.map((o) => (typeof o === "string" ? o : (o as { id: string }).id));
      const answered = apply(s, { type: "resolve-prompt", optionId: ids.includes("done") ? "done" : ids[0]! });
      if (answered.error) throw new Error(`fastForwardToRunnerTurn stuck: ${answered.error.message}`);
      s = answered.state;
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
    // Installing into a server with ice in it asks what to trash first: nothing.
    state = installed.state.pendingPrompt ? apply(installed.state, { type: "resolve-prompt", optionId: "done" }).state : installed.state;
    // Installed facedown from HQ, the ice has a new id (state/hiddenIds.ts).
    iceIds.push(installed.events.find((e) => e.kind === "installed")!.cardId as InstanceId);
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
