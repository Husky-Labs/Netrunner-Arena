import { getCard } from "@netrunner/data";
import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { putInHand, testSetup } from "../helpers/testGame.js";
import type { ServerId } from "../../src/state/ids.js";

function installIntoRemote(state: ReturnType<typeof newGame>, code: string, remoteId: ServerId | null) {
  const placed = putInHand(state, "corp", code);
  const destination = remoteId ? { serverId: remoteId } : { newRemote: true as const };
  const installed = apply(placed.state, { type: "click-install", cardId: placed.cardId, destination });
  if (installed.error) throw new Error(installed.error.message);
  const usedRemoteId = (remoteId ?? (Object.keys(installed.state.corp.servers).find((k) => k.startsWith("remote-")) as ServerId))!;
  return { state: installed.state, cardId: placed.cardId, remoteId: usedRemoteId };
}

function prepareToScore(state: ReturnType<typeof newGame>, cardId: ReturnType<typeof installIntoRemote>["cardId"]) {
  const def = getCard(state.cards[cardId]!.code);
  const advancementCost = "advancementCost" in def ? def.advancementCost : 0;
  const card = state.cards[cardId]!;
  return { ...state, cards: { ...state.cards, [cardId]: { ...card, counters: { ...card.counters, advancement: advancementCost } } } };
}

describe("30066 Malapert Data Vault", () => {
  it("searches R&D for a non-agenda card and adds it to HQ when an agenda is scored from its own server", () => {
    let state = newGame(testSetup());
    state = { ...state, corp: { ...state.corp, credits: 20 } };
    const upgrade = installIntoRemote(state, "30066", null);
    const rezzed = apply(upgrade.state, { type: "rez", cardId: upgrade.cardId }).state;
    const agenda = installIntoRemote(rezzed, "30067", upgrade.remoteId); // Offworld Office, same remote
    const prepared = prepareToScore(agenda.state, agenda.cardId);

    const hqBefore = prepared.corp.hq.length;
    const rdBefore = prepared.corp.rd.length;
    const result = apply(prepared, { type: "score", cardId: agenda.cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.corp.hq.length).toBe(hqBefore + 1);
    expect(result.state.corp.rd.length).toBe(rdBefore - 1);
  });

  it("does not trigger for an agenda scored from a different server", () => {
    let state = newGame(testSetup());
    state = { ...state, corp: { ...state.corp, credits: 20 } };
    const upgrade = installIntoRemote(state, "30066", null);
    const agenda = installIntoRemote(upgrade.state, "30067", null); // its own separate remote
    const prepared = prepareToScore(agenda.state, agenda.cardId);

    const hqBefore = prepared.corp.hq.length;
    const rdBefore = prepared.corp.rd.length;
    const result = apply(prepared, { type: "score", cardId: agenda.cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.corp.hq.length).toBe(hqBefore);
    expect(result.state.corp.rd.length).toBe(rdBefore);
  });
});
