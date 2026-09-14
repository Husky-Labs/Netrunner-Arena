import { getCard } from "@netrunner/data";
import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { installedId, putInHand, testSetup } from "../helpers/testGame.js";
import type { InstanceId, ServerId } from "../../src/state/ids.js";

function installIntoRemote(state: ReturnType<typeof newGame>, code: string, remoteId: ServerId | null) {
  const placed = putInHand(state, "corp", code);
  const destination = remoteId ? { serverId: remoteId } : { newRemote: true as const };
  const installed = apply(placed.state, { type: "click-install", cardId: placed.cardId, destination });
  if (installed.error) throw new Error(installed.error.message);
  // Installing beside another card asks what to trash first: nothing.
  const done = installed.state.pendingPrompt ? apply(installed.state, { type: "resolve-prompt", optionId: "done" }) : installed;
  const usedRemoteId = (remoteId ?? (Object.keys(done.state.corp.servers).find((k) => k.startsWith("remote-")) as ServerId))!;
  return { state: done.state, cardId: installedId(installed), remoteId: usedRemoteId };
}

function prepareToScore(state: ReturnType<typeof newGame>, cardId: ReturnType<typeof installIntoRemote>["cardId"]) {
  const def = getCard(state.cards[cardId]!.code);
  const advancementCost = "advancementCost" in def ? def.advancementCost : 0;
  const card = state.cards[cardId]!;
  return { ...state, cards: { ...state.cards, [cardId]: { ...card, counters: { ...card.counters, advancement: advancementCost } } } };
}

describe("30066 Malapert Data Vault", () => {
  it("lets the Corp search R&D for a non-agenda card to add to HQ when an agenda is scored from its own server", () => {
    let state = newGame(testSetup());
    state = { ...state, corp: { ...state.corp, credits: 20 } };
    const upgrade = installIntoRemote(state, "30066", null);
    const rezzed = apply(upgrade.state, { type: "rez", cardId: upgrade.cardId }).state;
    const agenda = installIntoRemote(rezzed, "30067", upgrade.remoteId); // Offworld Office, same remote
    const prepared = prepareToScore(agenda.state, agenda.cardId);

    const hqBefore = prepared.corp.hq.length;
    const rdBefore = prepared.corp.rd.length;
    const scored = apply(prepared, { type: "score", cardId: agenda.cardId });
    expect(scored.error).toBeUndefined();
    const options = (scored.state.pendingPrompt!.options as { id: string }[]).map((o) => o.id);
    expect(options[options.length - 1]).toBe("done");
    const found = options.slice(0, -1) as InstanceId[];
    expect(found.every((id) => getCard(scored.state.cards[id]!.code).typeCode !== "agenda")).toBe(true);
    expect(new Set(found.map((id) => scored.state.cards[id]!.code)).size).toBe(found.length); // one per distinct card

    const result = apply(scored.state, { type: "resolve-prompt", optionId: found[0]! });
    expect(result.state.corp.hq).toContain(found[0]);
    expect(result.state.corp.hq.length).toBe(hqBefore + 1);
    expect(result.state.corp.rd.length).toBe(rdBefore - 1);
    expect(result.events).toContainEqual(expect.objectContaining({ kind: "revealed", cardId: found[0] }));
  });

  it("does not trigger for an agenda scored from a different server", () => {
    let state = newGame(testSetup());
    // Spare clicks, so scoring doesn't end the turn and ask for a discard.
    state = { ...state, corp: { ...state.corp, credits: 20, clicks: 10 } };
    const upgrade = installIntoRemote(state, "30066", null);
    const agenda = installIntoRemote(upgrade.state, "30067", null); // its own separate remote
    const prepared = prepareToScore(agenda.state, agenda.cardId);

    const hqBefore = prepared.corp.hq.length;
    const rdBefore = prepared.corp.rd.length;
    const result = apply(prepared, { type: "score", cardId: agenda.cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.pendingPrompt).toBeNull();
    expect(result.state.corp.hq.length).toBe(hqBefore);
    expect(result.state.corp.rd.length).toBe(rdBefore);
  });
});
