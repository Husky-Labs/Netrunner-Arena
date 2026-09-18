import { getCard } from "@netrunner/data";
import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { installCost } from "../../src/actions/install.js";
import { newGame } from "../../src/state/game.js";
import type { GameState } from "../../src/state/game.js";
import { putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

function isIcebreaker(code: string): boolean {
  return getCard(code as never).subtypes.includes("Icebreaker");
}

function afterSuccessfulRun(state: GameState): GameState {
  let s = apply(state, { type: "run", serverId: "hq" }).state;
  s = apply(s, { type: "continue-movement" }).state;
  expect(s.runner.madeSuccessfulRunThisTurn).toBe(true);
  return s;
}

describe("30011 Mutual Favor", () => {
  it("lets the Runner pick which icebreaker to find, one option per distinct card", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30011");
    const distinctInStack = new Set(state.runner.stack.map((id) => state.cards[id]!.code).filter(isIcebreaker));
    expect(distinctInStack.size).toBeGreaterThan(1); // the default deck round-robins in several

    const result = apply(state, { type: "play", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.pendingPrompt?.kind).toBe("effect-choice");
    const options = result.state.pendingPrompt!.options as readonly { id: string }[];
    expect(new Set(options.map((o) => result.state.cards[o.id as never]!.code))).toEqual(distinctInStack);
  });

  it("adds the chosen icebreaker to the grip if no successful run was made this turn", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30011");
    const played = apply(state, { type: "play", cardId }).state;
    const pick = (played.pendingPrompt!.options as readonly { id: string }[])[0]!.id;

    const result = apply(played, { type: "resolve-prompt", optionId: pick });
    expect(result.error).toBeUndefined();
    expect(result.state.pendingPrompt).toBeNull();
    expect(result.state.runner.grip).toContain(pick);
    expect(result.state.runner.stack).not.toContain(pick);
    expect(result.events).toContainEqual(expect.objectContaining({ kind: "revealed", cardId: pick }));
  });

  it("after a successful run, offers to install the icebreaker, paying its install cost", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30011");
    let s = afterSuccessfulRun({ ...state, runner: { ...state.runner, credits: 20 } });
    s = apply(s, { type: "play", cardId }).state;
    const pick = (s.pendingPrompt!.options as readonly { id: string }[])[0]!.id as never;
    s = apply(s, { type: "resolve-prompt", optionId: pick }).state;
    const options = s.pendingPrompt!.options as readonly { id: string }[];
    expect(options.map((o) => o.id)).toEqual(["install", "grip"]);

    const cost = installCost(s, s.cards[pick]!.code);
    const def = getCard(s.cards[pick]!.code);
    const result = apply(s, { type: "resolve-prompt", optionId: "install" });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.rig.programs).toContain(pick);
    expect(result.state.runner.credits).toBe(s.runner.credits - cost);
    expect(result.state.runner.memoryUnits.used).toBe(s.runner.memoryUnits.used + (def.typeCode === "program" ? (def.memoryCost ?? 0) : 0));
  });

  it("goes straight to the grip when the icebreaker can't be paid for", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30011");
    let s = afterSuccessfulRun(state);
    s = { ...s, runner: { ...s.runner, credits: 0 } };
    s = apply(s, { type: "play", cardId }).state;
    const options = s.pendingPrompt!.options as readonly { id: string }[];
    const free = options.find((o) => installCost(s, s.cards[o.id as never]!.code) === 0);
    const paid = options.find((o) => installCost(s, s.cards[o.id as never]!.code) > 0)!;
    void free;

    const result = apply(s, { type: "resolve-prompt", optionId: paid.id });
    expect(result.state.pendingPrompt).toBeNull();
    expect(result.state.runner.grip).toContain(paid.id);
  });

  it("no-ops if the stack has no icebreaker", () => {
    let state = fastForwardToRunnerTurn(newGame(testSetup()));
    state = { ...state, runner: { ...state.runner, stack: [] } };
    const { state: withCard, cardId } = putInHand(state, "runner", "30011");
    const result = apply(withCard, { type: "play", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.pendingPrompt).toBeNull();
  });
});
