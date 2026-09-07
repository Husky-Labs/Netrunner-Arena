import { asCardCode } from "@netrunner/data";
import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { installAndPrepareToScore, putInHand, testSetup } from "../helpers/testGame.js";

function withTao() {
  const setup = testSetup();
  return { ...setup, runner: { ...setup.runner, identityCode: asCardCode("30019") } };
}

describe("30019 Tāo Salonga: Telepresence Magician", () => {
  it("swaps 2 installed ice when an agenda is scored, if at least 2 ice are installed", () => {
    let state = newGame(withTao());
    state = { ...state, corp: { ...state.corp, credits: 20, clicks: 10 } };
    const ice1 = putInHand(state, "corp", "30073"); // Tithe
    let s = apply(ice1.state, { type: "click-install", cardId: ice1.cardId, destination: { newRemote: true } }).state;
    const remote1 = Object.keys(s.corp.servers).find((k) => k.startsWith("remote-"))!;

    const ice2 = putInHand(s, "corp", "30055"); // Ping
    s = apply(ice2.state, { type: "click-install", cardId: ice2.cardId, destination: { newRemote: true } }).state;
    const remote2 = Object.keys(s.corp.servers).find((k) => k.startsWith("remote-") && k !== remote1)!;

    expect(s.corp.servers[remote1 as never]!.ice).toEqual([ice1.cardId]);
    expect(s.corp.servers[remote2 as never]!.ice).toEqual([ice2.cardId]);

    const { state: prepared, cardId } = installAndPrepareToScore(s, "30067");
    const result = apply(prepared, { type: "score", cardId });
    expect(result.error).toBeUndefined();
    // With exactly 2 ice installed anywhere, the swap is fully deterministic: they trade servers.
    expect(result.state.corp.servers[remote1 as never]!.ice).toEqual([ice2.cardId]);
    expect(result.state.corp.servers[remote2 as never]!.ice).toEqual([ice1.cardId]);
    expect(result.state.cards[ice1.cardId]!.zone).toEqual({ kind: "server-ice", serverId: remote2 });
    expect(result.state.cards[ice2.cardId]!.zone).toEqual({ kind: "server-ice", serverId: remote1 });
  });

  it("does not error with fewer than 2 ice installed", () => {
    const state = newGame(withTao());
    const { state: prepared, cardId } = installAndPrepareToScore(state, "30067");
    const result = apply(prepared, { type: "score", cardId });
    expect(result.error).toBeUndefined();
  });
});
