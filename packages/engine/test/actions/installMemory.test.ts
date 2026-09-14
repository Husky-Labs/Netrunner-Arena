import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { explainCardUnavailable } from "../../src/actions/explain.js";
import { legalActions } from "../../src/actions/legal.js";
import { newGame, type GameState } from "../../src/state/game.js";
import type { InstanceId } from "../../src/state/ids.js";
import { buildIceScenario, fastForwardToRunnerTurn } from "../helpers/runScenario.js";
import { installAndPrepareToScore, putInHand, testSetup } from "../helpers/testGame.js";

const BUZZSAW = "30005";
const CLEAVER = "30006";
const FERMENTER = "30007";
const LEECH = "30008";
const MUTUAL_FAVOR = "30011";
const TRANQUILIZER = "30017"; // a Trojan
const PANTOGRAPH = "30023"; // a console, +1 MU
const ECHELON = "30025";
const MEMORY_DIAMOND = "30031"; // +1 MU
const MAYFLY = "30032"; // 2 MU

function runnerTurn(): GameState {
  const s = fastForwardToRunnerTurn(newGame(testSetup()));
  return { ...s, runner: { ...s.runner, clicks: 20, credits: 50 } };
}

/** Installs each card from the grip with the install action, none of which should ask anything. */
function install(state: GameState, codes: string[], hostTarget?: InstanceId): { state: GameState; ids: InstanceId[] } {
  let s = state;
  const ids: InstanceId[] = [];
  for (const code of codes) {
    const placed = putInHand(s, "runner", code);
    const result = apply(placed.state, { type: "click-install", cardId: placed.cardId, ...(hostTarget ? { hostTarget } : {}) });
    expect(result.error).toBeUndefined();
    expect(result.state.pendingPrompt).toBeNull();
    s = result.state;
    ids.push(placed.cardId);
  }
  return { state: s, ids };
}

function answer(state: GameState, optionId: string): GameState {
  const result = apply(state, { type: "resolve-prompt", optionId });
  expect(result.error).toBeUndefined();
  return result.state;
}

function promptOptionIds(state: GameState): string[] {
  return (state.pendingPrompt?.options ?? []).map((option) => (option as { id: string }).id);
}

describe("installing a program over full memory (CR §8.5.6c)", () => {
  it("offers the install, then has the Runner trash a program before paying for it", () => {
    const rig = install(runnerTurn(), [CLEAVER, BUZZSAW, ECHELON, FERMENTER]);
    expect(rig.state.runner.memoryUnits).toEqual({ available: 4, used: 4 });
    const leech = putInHand(rig.state, "runner", LEECH);
    const before = leech.state;
    // One action for the card, not one per program it could trash.
    expect(legalActions(before, "runner").filter((a) => a.type === "click-install" && a.cardId === leech.cardId)).toEqual([
      { type: "click-install", cardId: leech.cardId },
    ]);

    const started = apply(before, { type: "click-install", cardId: leech.cardId });
    expect(started.error).toBeUndefined();
    let s = started.state;
    expect(s.pendingPrompt).toMatchObject({ player: "runner", kind: "choose-card", text: "Installing Leech (1 MU): trash installed programs until it fits" });
    expect(promptOptionIds(s)).toEqual(rig.ids);
    expect(s.runner.clicks).toBe(before.runner.clicks - 1);
    expect(s.runner.credits).toBe(before.runner.credits);
    expect(s.runner.grip).toContain(leech.cardId);

    const fermenter = rig.ids[3]!;
    const trashed = apply(s, { type: "resolve-prompt", optionId: fermenter });
    expect(trashed.error).toBeUndefined();
    s = trashed.state;
    expect(s.pendingPrompt).toBeNull();
    expect(s.runner.rig.programs).toEqual([...rig.ids.slice(0, 3), leech.cardId]);
    expect(s.runner.heap).toContain(fermenter);
    expect(s.runner.memoryUnits).toEqual({ available: 4, used: 4 });
    expect(s.runner.credits).toBe(before.runner.credits - 1);
    const trashedAt = trashed.events.findIndex((e) => e.kind === "trashed" && e.cardId === fermenter && e.by === "runner");
    const installedAt = trashed.events.findIndex((e) => e.kind === "installed" && e.cardId === leech.cardId);
    expect(trashedAt).toBeGreaterThanOrEqual(0);
    expect(installedAt).toBeGreaterThan(trashedAt);
  });

  it("keeps asking until a program that needs more than one frees fits", () => {
    const rig = install(runnerTurn(), [CLEAVER, BUZZSAW, ECHELON, FERMENTER]);
    const mayfly = putInHand(rig.state, "runner", MAYFLY);
    let s = apply(mayfly.state, { type: "click-install", cardId: mayfly.cardId }).state;
    s = answer(s, rig.ids[3]!);
    expect(promptOptionIds(s)).toEqual(rig.ids.slice(0, 3));
    expect(s.runner.rig.programs).not.toContain(mayfly.cardId);
    expect(s.runner.credits).toBe(mayfly.state.runner.credits);

    s = answer(s, rig.ids[2]!);
    expect(s.pendingPrompt).toBeNull();
    expect(s.runner.rig.programs).toEqual([rig.ids[0], rig.ids[1], mayfly.cardId]);
    expect(s.runner.memoryUnits).toEqual({ available: 4, used: 4 });
    expect(s.runner.heap).toEqual(expect.arrayContaining([rig.ids[2], rig.ids[3]]));
  });

  it("counts a program hosted on ice, and lets the Runner trash it", () => {
    const scenario = buildIceScenario(["30072"], CLEAVER);
    const iceId = scenario.iceIds[0]!;
    const start: GameState = { ...scenario.state, runner: { ...scenario.state.runner, clicks: 20, credits: 50 } };
    const hosted = install(start, [TRANQUILIZER], iceId);
    const rig = install(hosted.state, [BUZZSAW, ECHELON]);
    expect(rig.state.runner.memoryUnits.used).toBe(4);
    const tranquilizer = hosted.ids[0]!;

    const leech = putInHand(rig.state, "runner", LEECH);
    let s = apply(leech.state, { type: "click-install", cardId: leech.cardId }).state;
    expect(promptOptionIds(s)).toEqual([scenario.breakerId, tranquilizer, ...rig.ids]);
    s = answer(s, tranquilizer);
    expect(s.pendingPrompt).toBeNull();
    expect(s.cards[iceId]!.hosted).toEqual([]);
    expect(s.runner.heap).toContain(tranquilizer);
    expect(s.runner.rig.programs).toContain(leech.cardId);
  });

  it("counts the memory hardware adds", () => {
    const rig = install(runnerTurn(), [MEMORY_DIAMOND, CLEAVER, BUZZSAW, ECHELON, FERMENTER]);
    expect(rig.state.runner.memoryUnits).toEqual({ available: 5, used: 4 });
    const full = install(rig.state, [LEECH]); // a fifth program fits without asking

    const mayfly = putInHand(full.state, "runner", MAYFLY);
    let s = apply(mayfly.state, { type: "click-install", cardId: mayfly.cardId }).state;
    expect(promptOptionIds(s)).toEqual([...rig.ids.slice(1), ...full.ids]);
    s = answer(s, full.ids[0]!);
    s = answer(s, rig.ids[4]!);
    expect(s.pendingPrompt).toBeNull();
    expect(s.runner.memoryUnits).toEqual({ available: 5, used: 5 });
  });

  it("isn't offered when trashing every installed program still wouldn't make room, and says why", () => {
    const rig = install(runnerTurn(), [FERMENTER]);
    const small: GameState = { ...rig.state, runner: { ...rig.state.runner, memoryUnits: { available: 1, used: 1 } } };
    const { state, cardId } = putInHand(small, "runner", MAYFLY);
    expect(legalActions(state, "runner")).not.toContainEqual({ type: "click-install", cardId });
    expect(apply(state, { type: "click-install", cardId }).error?.message).toBe("Not enough memory units");
    expect(explainCardUnavailable(state, "runner", cardId)).toBe("Needs 2 MU; even after trashing every installed program, only 1 MU would be free.");
  });

  it("makes room the same way when Pantograph installs from the grip", () => {
    const rig = install(runnerTurn(), [PANTOGRAPH, CLEAVER, BUZZSAW, ECHELON, FERMENTER, LEECH]);
    expect(rig.state.runner.memoryUnits).toEqual({ available: 5, used: 5 });
    const mayfly = putInHand(rig.state, "runner", MAYFLY);
    let s: GameState = { ...mayfly.state, runner: { ...mayfly.state.runner, grip: [mayfly.cardId] } };
    for (let i = 0; i < 50 && !(s.turn.activePlayer === "corp" && !s.pendingPrompt); i++) {
      s = s.pendingPrompt ? answer(s, promptOptionIds(s)[0]!) : apply(s, { type: "click-credit" }).state;
    }
    const agenda = installAndPrepareToScore(s, "30067");
    s = apply(agenda.state, { type: "score", cardId: agenda.cardId }).state;
    const offer = (s.pendingPrompt?.options as { id: string; label: string }[]).find((o) => o.id === mayfly.cardId);
    expect(offer?.label).toBe("Mayfly (1c), trashing programs to free 2 MU");

    const credits = s.runner.credits;
    s = answer(s, mayfly.cardId);
    expect(s.pendingPrompt?.kind).toBe("choose-card");
    s = answer(answer(s, rig.ids[4]!), rig.ids[5]!);
    expect(s.pendingPrompt).toBeNull();
    expect(s.runner.rig.programs).toContain(mayfly.cardId);
    expect(s.runner.credits).toBe(credits - 1);
  });

  it("makes room the same way when Mutual Favor installs the icebreaker it found", () => {
    const rig = install(runnerTurn(), [CLEAVER, BUZZSAW, ECHELON, FERMENTER]);
    const favor = putInHand(rig.state, "runner", MUTUAL_FAVOR);
    let s = apply(favor.state, { type: "run", serverId: "hq" }).state;
    s = apply(s, { type: "continue-movement" }).state;
    expect(s.runner.madeSuccessfulRunThisTurn).toBe(true);
    s = apply(s, { type: "play", cardId: favor.cardId }).state;
    const found = promptOptionIds(s)[0]!;
    s = answer(s, found);
    expect(promptOptionIds(s)).toEqual(["install", "grip"]);
    const stackSize = s.runner.stack.length;

    s = answer(s, "install");
    for (let i = 0; i < 4 && s.pendingPrompt; i++) s = answer(s, promptOptionIds(s)[0]!);
    expect(s.pendingPrompt).toBeNull();
    expect(s.runner.rig.programs).toContain(found);
    expect(s.runner.stack).not.toContain(found);
    expect(s.runner.stack).toHaveLength(stackSize - 1);
  });
});
