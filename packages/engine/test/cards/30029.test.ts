import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { encounterBreakers } from "../../src/actions/explain.js";
import { legalActions } from "../../src/actions/legal.js";
import { evaluateCondition } from "../../src/effects/resolve.js";
import { newGame, type GameState } from "../../src/state/game.js";
import type { ServerId } from "../../src/state/ids.js";
import { installedId, putInHand, putOnTopOfRD, testSetup } from "../helpers/testGame.js";
import { buildIceScenario, fastForwardToRunnerTurn } from "../helpers/runScenario.js";

/** Plays Overclock on `serverId`, leaving `pool` credits in the Runner's credit pool once its 1 credit play cost is paid. */
function overclock(state: GameState, serverId: ServerId, pool: number): GameState {
  const placed = putInHand({ ...state, runner: { ...state.runner, credits: pool + 1 } }, "runner", "30029");
  const played = apply(placed.state, { type: "play", cardId: placed.cardId });
  if (played.error) throw new Error(played.error.message);
  const chosen = apply(played.state, { type: "resolve-prompt", optionId: serverId });
  if (chosen.error) throw new Error(chosen.error.message);
  return chosen.state;
}

/** Overclock on a remote protected by one piece of ice, rezzed and being encountered. */
function encounterWithOverclock(iceCode: string, breakerCode: string, pool: number) {
  const { state, iceIds, breakerId, remoteId } = buildIceScenario([iceCode], breakerCode);
  let s = overclock(state, remoteId, pool);
  s = apply(s, { type: "rez", cardId: iceIds[0]! }).state;
  expect(s.run?.phase).toBe("encounter-ice");
  return { state: s, iceId: iceIds[0]!, breakerId };
}

describe("30029 Overclock", () => {
  it("puts 5 credits on the run instead of in the Runner's credit pool, after the Runner picks a server", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(base, "runner", "30029");
    const creditsBefore = state.runner.credits;
    const played = apply(state, { type: "play", cardId });
    expect(played.error).toBeUndefined();
    expect(played.state.runner.credits).toBe(creditsBefore - 1);
    expect(played.state.pendingPrompt?.kind).toBe("effect-choice");

    const chosen = apply(played.state, { type: "resolve-prompt", optionId: "hq" });
    expect(chosen.state.run?.attackedServer).toBe("hq");
    expect(chosen.state.run?.runCredits).toBe(5);
    expect(chosen.state.runner.credits).toBe(creditsBefore - 1);
  });

  it("pays to break a subroutine", () => {
    // Whitespace (Code Gate, strength 0) against Buzzsaw (1c: break up to 2 code gate subroutines).
    const { state, iceId, breakerId } = encounterWithOverclock("30074", "30005", 0);
    expect(legalActions(state, "runner")).toContainEqual({ type: "break-subroutines", breakerId, abilityIndex: 0 });
    expect(encounterBreakers(state)!.breakers.find((b) => b.breakerId === breakerId)!.blockedReason).toBeNull();

    const broken = apply(state, { type: "break-subroutines", breakerId, abilityIndex: 0 });
    expect(broken.error).toBeUndefined();
    expect(broken.state.run!.brokenSubroutines[iceId]).toEqual([0, 1]);
    expect(broken.state.run!.runCredits).toBe(4);
    expect(broken.state.runner.credits).toBe(0);
  });

  it("pays to boost strength", () => {
    // Palisade (strength 4 on a remote) against Marjanah (strength 1, 1c: +1 strength).
    const { state, breakerId } = encounterWithOverclock("30072", "30016", 0);
    expect(legalActions(state, "runner")).toContainEqual({ type: "pump-strength", breakerId, abilityIndex: 0 });

    const pumped = apply(state, { type: "pump-strength", breakerId, abilityIndex: 0 });
    expect(pumped.error).toBeUndefined();
    expect(pumped.state.run!.strengthBoosts[breakerId]).toBe(1);
    expect(pumped.state.run!.runCredits).toBe(4);
    expect(pumped.state.runner.credits).toBe(0);
  });

  it("pays to trash a card on access", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state: withAsset, cardId } = putOnTopOfRD(base, "30037"); // Nico Campaign, trash cost 2
    let s = overclock(withAsset, "rd", 0);
    s = apply(s, { type: "continue-movement" }).state;
    expect(s.pendingPrompt?.kind).toBe("access-trash-decision");
    expect(s.pendingPrompt?.options).toContain("trash");

    const trashed = apply(s, { type: "resolve-prompt", optionId: "trash" });
    expect(trashed.error).toBeUndefined();
    expect(trashed.state.corp.archivesFaceUp).toContain(cardId);
    expect(trashed.state.runner.credits).toBe(0);
  });

  it("pays Manegarm Skunkworks' \"end the run unless the Runner pays\" cost", () => {
    let base = newGame(testSetup());
    base = { ...base, corp: { ...base.corp, credits: 20 } };
    const placed = putInHand(base, "corp", "30042"); // Manegarm Skunkworks: end the run unless the Runner spends 2 clicks or pays 5 credits
    const installedManegarm = apply(placed.state, { type: "click-install", cardId: placed.cardId, destination: { newRemote: true } });
    let s = apply(installedManegarm.state, { type: "rez", cardId: installedId(installedManegarm) }).state;
    s = fastForwardToRunnerTurn(s);
    const remoteId = Object.keys(s.corp.servers).find((k) => k.startsWith("remote-"))! as ServerId;

    s = overclock(s, remoteId, 0);
    s = apply(s, { type: "continue-movement" }).state;
    const options = (s.pendingPrompt!.options as { id: string }[]).map((o) => o.id);
    expect(options).toContain("pay-credits");

    const paid = apply(s, { type: "resolve-prompt", optionId: "pay-credits" });
    expect(paid.error).toBeUndefined();
    expect(paid.state.runner.credits).toBe(0);
    expect(paid.events).toContainEqual(expect.objectContaining({ kind: "run-complete", successful: true }));
  });

  it("pays Funhouse's \"give the Runner 1 tag unless they pay 4 credits\" subroutine", () => {
    const { state, iceIds, remoteId } = buildIceScenario(["30054"], "30008"); // Funhouse, with Leech installed
    let s = overclock(state, remoteId, 0);
    s = apply(s, { type: "rez", cardId: iceIds[0]! }).state;
    s = apply(s, { type: "resolve-prompt", optionId: "take-tag" }).state; // Funhouse's "when encountered"
    const tagsBefore = s.runner.tags;
    s = apply(s, { type: "continue-encounter" }).state;
    expect((s.pendingPrompt!.options as { id: string }[]).map((o) => o.id)).toContain("pay");

    const paid = apply(s, { type: "resolve-prompt", optionId: "pay" });
    expect(paid.error).toBeUndefined();
    expect(paid.state.runner.tags).toBe(tagsBefore);
    expect(paid.state.runner.credits).toBe(0);
    expect(paid.state.run!.runCredits).toBe(1);
  });

  it("spends the run's credits before the Runner's credit pool", () => {
    const { state, breakerId } = encounterWithOverclock("30072", "30016", 3);
    let s = state;
    // 3 boosts reach Palisade's strength 4, a 4th is 1 more; then the 2c break. 6 credits in all: 5 from the run, 1 from the pool.
    for (let i = 0; i < 4; i++) {
      s = apply(s, { type: "pump-strength", breakerId, abilityIndex: 0 }).state;
      expect(s.runner.credits).toBe(3);
    }
    expect(s.run!.runCredits).toBe(1);
    const broken = apply(s, { type: "break-subroutines", breakerId, abilityIndex: 0 });
    expect(broken.error).toBeUndefined();
    expect(broken.state.run!.runCredits).toBe(0);
    expect(broken.state.runner.credits).toBe(2);
  });

  it("loses whatever is left when the run ends", () => {
    const base = fastForwardToRunnerTurn(newGame(testSetup()));
    let s = overclock(base, "archives", 2);
    s = apply(s, { type: "continue-movement" }).state;
    expect(s.run).toBeNull();
    expect(s.runner.credits).toBe(2);

    const nextRun = apply(s, { type: "run", serverId: "hq" });
    expect(nextRun.error).toBeUndefined();
    expect(nextRun.state.run?.runCredits).toBe(0);
  });

  it("doesn't count toward conditions that check the Runner's credits", () => {
    // Whitespace: "The Runner loses 3 credits." then "If the Runner has 6 credits or less, end the run."
    const { state } = encounterWithOverclock("30074", "30005", 9);
    expect(evaluateCondition(state, { kind: "runnerCreditsAtMost", amount: 9 })).toBe(true);

    const resolved = apply(state, { type: "continue-encounter" });
    expect(resolved.error).toBeUndefined();
    // Losing credits isn't paying them: all 3 come out of the pool, leaving 6. The 5 on the run don't lift the Runner over 6.
    expect(resolved.state.runner.credits).toBe(6);
    expect(resolved.state.run).toBeNull();
  });
});
