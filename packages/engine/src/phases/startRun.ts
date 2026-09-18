import type { GameEvent } from "../actions/types.js";
import type { Effect } from "../effects/types.js";
import type { GameState } from "../state/game.js";
import type { InstanceId, ServerId } from "../state/ids.js";
import type { RunState } from "../state/run.js";
import { getServer } from "../state/zones.js";

/** What a run event (Jailbreak, Tread Lightly, Overclock, Red Team) sets on the run it starts; the run action sets none. */
export interface RunOptions {
  accessBonus?: number | undefined;
  onSuccess?: Effect | undefined;
  onSuccessSelfId?: InstanceId | undefined;
  rezCostModifier?: number | undefined;
  runCredits?: number | undefined;
}

/**
 * CR §11.4 Initiation: announce the server, fill the bad publicity fund, set
 * position to the outermost ice, and record the server in
 * `ranServersThisTurn` (Red Team's "a central server you have not run this
 * turn"). Shared by the run action and run events; kept in its own module so
 * effects/resolve.ts can use it without an import cycle through phases/run.ts.
 */
export function startRun(state: GameState, serverId: ServerId, options: RunOptions = {}): { state: GameState; events: GameEvent[] } {
  const server = getServer(state, serverId);
  const run: RunState = {
    attackedServer: serverId,
    phase: "initiation",
    approachIndex: server.ice.length - 1,
    successful: false,
    brokenSubroutines: {},
    strengthBoosts: {},
    accessCountModifier: options.accessBonus ?? 0,
    rezCostModifier: options.rezCostModifier ?? 0,
    badPublicityFund: state.corp.badPublicity,
    runCredits: options.runCredits ?? 0,
    breach: null,
    onSuccessEffect: options.onSuccess ?? null,
    onSuccessSelfId: options.onSuccessSelfId ?? null,
    stoleAgendaDuringRun: false,
    accessCount: 0,
    cannotStealOrTrashThisRun: false,
    subroutineResumeIndex: null,
    persistentTriggers: [],
  };
  const next: GameState = { ...state, run, runner: { ...state.runner, ranServersThisTurn: [...state.runner.ranServersThisTurn, serverId] } };
  return { state: next, events: [{ kind: "run-initiated", serverId }] };
}
