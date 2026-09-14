import { asCardCode } from "@netrunner/data";
import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import type { ServerId } from "../../src/state/ids.js";
import { installAndPrepareToScore, installedId, putInHand, testSetup } from "../helpers/testGame.js";

function withTao() {
  const setup = testSetup();
  return { ...setup, runner: { ...setup.runner, identityCode: asCardCode("30019") } };
}

/** Tithe and Ping in two separate remotes, and an agenda ready to score. */
function twoIceAndAnAgenda() {
  let state = newGame(withTao());
  state = { ...state, corp: { ...state.corp, credits: 20, clicks: 10 } };
  const ice1 = putInHand(state, "corp", "30073"); // Tithe
  const installed1 = apply(ice1.state, { type: "click-install", cardId: ice1.cardId, destination: { newRemote: true } });
  let s = installed1.state;
  const remote1 = Object.keys(s.corp.servers).find((k) => k.startsWith("remote-"))! as ServerId;
  const ice2 = putInHand(s, "corp", "30055"); // Ping
  const installed2 = apply(ice2.state, { type: "click-install", cardId: ice2.cardId, destination: { newRemote: true } });
  s = installed2.state;
  const remote2 = Object.keys(s.corp.servers).find((k) => k.startsWith("remote-") && k !== remote1)! as ServerId;
  const scoring = installAndPrepareToScore(s, "30067");
  return { state: scoring.state, agendaId: scoring.cardId, ice1: installedId(installed1), ice2: installedId(installed2), remote1, remote2 };
}

describe("30019 Tāo Salonga: Telepresence Magician", () => {
  it("lets the Runner choose 2 installed pieces of ice to swap when an agenda is scored", () => {
    const { state, agendaId, ice1, ice2, remote1, remote2 } = twoIceAndAnAgenda();
    const scored = apply(state, { type: "score", cardId: agendaId });
    expect(scored.error).toBeUndefined();
    expect(scored.state.pendingPrompt?.kind).toBe("choose-card");
    expect(scored.state.pendingPrompt?.player).toBe("runner");
    expect((scored.state.pendingPrompt!.options as { id: string }[]).map((o) => o.id)).toEqual([ice1, ice2, "done"]);

    const first = apply(scored.state, { type: "resolve-prompt", optionId: ice1 });
    expect((first.state.pendingPrompt!.options as { id: string }[]).map((o) => o.id)).toEqual([ice2, "done"]);
    const swapped = apply(first.state, { type: "resolve-prompt", optionId: ice2 }).state;

    expect(swapped.corp.servers[remote1]!.ice).toEqual([ice2]);
    expect(swapped.corp.servers[remote2]!.ice).toEqual([ice1]);
    expect(swapped.cards[ice1]!.zone).toEqual({ kind: "server-ice", serverId: remote2 });
    expect(swapped.cards[ice2]!.zone).toEqual({ kind: "server-ice", serverId: remote1 });
  });

  it("can be declined, leaving the ice where it is", () => {
    const { state, agendaId, ice1, remote1 } = twoIceAndAnAgenda();
    const scored = apply(state, { type: "score", cardId: agendaId }).state;
    const declined = apply(scored, { type: "resolve-prompt", optionId: "done" }).state;
    expect(declined.pendingPrompt).toBeNull();
    expect(declined.corp.servers[remote1]!.ice).toEqual([ice1]);
  });

  it("doesn't ask with fewer than 2 ice installed", () => {
    const state = newGame(withTao());
    const { state: prepared, cardId } = installAndPrepareToScore(state, "30067");
    const result = apply(prepared, { type: "score", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.pendingPrompt).toBeNull();
  });
});
