import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { legalActions } from "../../src/actions/legal.js";
import { newGame } from "../../src/state/game.js";
import type { ServerId } from "../../src/state/ids.js";
import { moveCard } from "../../src/state/zones.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";
import { putInHand, testSetup } from "../helpers/testGame.js";

function findRemoteId(servers: Record<string, unknown>): ServerId {
  const id = Object.keys(servers).find((key) => key.startsWith("remote-"));
  if (!id) throw new Error("expected a remote server to exist");
  return id as ServerId;
}

describe("click-install (CR §8.5)", () => {
  it("installs Corp ice into a new remote's outermost position without paying its rez cost", () => {
    const base = newGame(testSetup());
    const withCredits = { ...base, corp: { ...base.corp, credits: 10 } };
    const { state, cardId } = putInHand(withCredits, "corp", "30038"); // Ansel 1.0, rez cost 6
    const result = apply(state, { type: "click-install", cardId, destination: { newRemote: true } });
    expect(result.error).toBeUndefined();
    expect(result.state.corp.credits).toBe(state.corp.credits);
    const remoteId = findRemoteId(result.state.corp.servers);
    expect(result.state.corp.servers[remoteId]!.ice).toEqual([cardId]);
    const card = result.state.cards[cardId]!;
    expect(card.rezzed).toBe(false);
    expect(card.zone).toEqual({ kind: "server-ice", serverId: remoteId });
  });

  it("charges 1 credit for each piece of ice already protecting the server", () => {
    const base = newGame(testSetup());
    let s = { ...base, corp: { ...base.corp, credits: 10 } };
    const palisade = putInHand(s, "corp", "30072");
    const tithe = putInHand(palisade.state, "corp", "30073");
    const ping = putInHand(tithe.state, "corp", "30055");
    s = ping.state;

    s = apply(s, { type: "click-install", cardId: palisade.cardId, destination: { serverId: "hq" } }).state;
    expect(s.corp.credits).toBe(10);
    s = apply(s, { type: "click-install", cardId: tithe.cardId, destination: { serverId: "hq" } }).state;
    expect(s.corp.credits).toBe(9);
    s = apply(s, { type: "click-install", cardId: ping.cardId, destination: { serverId: "hq" } }).state;
    expect(s.corp.credits).toBe(7);
    expect(s.corp.servers.hq!.ice).toEqual([palisade.cardId, tithe.cardId, ping.cardId]);
  });

  it("installs assets and upgrades without paying their rez cost", () => {
    const base = newGame(testSetup());
    const nico = putInHand(base, "corp", "30037"); // Nico Campaign, rez cost 2
    const manegarm = putInHand(nico.state, "corp", "30042"); // Manegarm Skunkworks, rez cost 2
    let s = apply(manegarm.state, { type: "click-install", cardId: nico.cardId, destination: { newRemote: true } }).state;
    const remoteId = findRemoteId(s.corp.servers);
    s = apply(s, { type: "click-install", cardId: manegarm.cardId, destination: { serverId: remoteId } }).state;
    expect(s.corp.credits).toBe(base.corp.credits);
    expect(s.corp.servers[remoteId]!.root).toEqual([nico.cardId, manegarm.cardId]);
  });

  it("refuses a second agenda or asset in a remote that already holds one, and doesn't offer it", () => {
    const base = newGame(testSetup());
    const nico = putInHand(base, "corp", "30037");
    const urtica = putInHand(nico.state, "corp", "30045"); // another asset
    const offworld = putInHand(urtica.state, "corp", "30067"); // an agenda
    const s = apply(offworld.state, { type: "click-install", cardId: nico.cardId, destination: { newRemote: true } }).state;
    const remoteId = findRemoteId(s.corp.servers);

    expect(apply(s, { type: "click-install", cardId: urtica.cardId, destination: { serverId: remoteId } }).error).toBeDefined();
    expect(apply(s, { type: "click-install", cardId: offworld.cardId, destination: { serverId: remoteId } }).error).toBeDefined();
    const offered = legalActions(s, "corp").filter(
      (a) => a.type === "click-install" && a.destination !== undefined && "serverId" in a.destination && a.destination.serverId === remoteId
    );
    expect(offered.map((a) => (a.type === "click-install" ? a.cardId : null))).not.toContain(urtica.cardId);
    expect(offered.map((a) => (a.type === "click-install" ? a.cardId : null))).not.toContain(offworld.cardId);
  });

  it("rejects installing an agenda into a central server", () => {
    const base = newGame(testSetup());
    const { state, cardId } = putInHand(base, "corp", "30067"); // Offworld Office, agenda
    const result = apply(state, { type: "click-install", cardId, destination: { serverId: "hq" } });
    expect(result.error).toBeDefined();
  });

  it("installs an agenda into a new remote's root", () => {
    const base = newGame(testSetup());
    const { state, cardId } = putInHand(base, "corp", "30067");
    const result = apply(state, { type: "click-install", cardId, destination: { newRemote: true } });
    expect(result.error).toBeUndefined();
    const remoteId = findRemoteId(result.state.corp.servers);
    expect(result.state.corp.servers[remoteId]!.root).toEqual([cardId]);
    // Agendas have no install cost.
    expect(result.state.corp.credits).toBe(state.corp.credits);
  });

  it("destroys a remote once its last card is removed (spec §5.1)", () => {
    const base = newGame(testSetup());
    const { state, cardId } = putInHand(base, "corp", "30067");
    const installed = apply(state, { type: "click-install", cardId, destination: { newRemote: true } }).state;
    const remoteId = findRemoteId(installed.corp.servers);
    // Score it away (it's an 4-advancement agenda so we cheat the counters directly for this test).
    const withAdvancement = {
      ...installed,
      cards: {
        ...installed.cards,
        [cardId]: { ...installed.cards[cardId]!, counters: { ...installed.cards[cardId]!.counters, advancement: 4 } },
      },
    };
    const scored = apply(withAdvancement, { type: "score", cardId });
    expect(scored.error).toBeUndefined();
    expect(scored.state.corp.servers[remoteId]).toBeUndefined();
    expect(scored.state.corp.scoreArea).toContain(cardId);
    expect(scored.state.corp.agendaPoints).toBe(2);
  });

  it("installs a Runner program into the rig and consumes memory units", () => {
    const s = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(s, "runner", "30007"); // Fermenter, cost 1, mu 1

    const result = apply(state, { type: "click-install", cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.rig.programs).toEqual([cardId]);
    expect(result.state.runner.memoryUnits.used).toBe(1);
    expect(result.state.runner.credits).toBe(state.runner.credits - 1);
  });

  it("frees a program's memory units when it leaves the rig", () => {
    const s = fastForwardToRunnerTurn(newGame(testSetup()));
    const { state, cardId } = putInHand(s, "runner", "30007");
    const installed = apply(state, { type: "click-install", cardId }).state;
    expect(installed.runner.memoryUnits.used).toBe(1);
    const trashed = moveCard(installed, cardId, { kind: "heap" });
    expect(trashed.runner.memoryUnits.used).toBe(0);
  });

  it("rejects a program install that would exceed available memory", () => {
    let s = fastForwardToRunnerTurn(newGame(testSetup()));
    // Fill all 4 base MU with two 2-cost/2-mu-ish installs is awkward with SG's
    // pool, so directly saturate memory for this test instead.
    s = { ...s, runner: { ...s.runner, memoryUnits: { available: 4, used: 4 } } };
    const withCard = putInHand(s, "runner", "30007");
    const result = apply(withCard.state, { type: "click-install", cardId: withCard.cardId });
    expect(result.error).toBeDefined();
  });

  it("allows only one console per player", () => {
    let s = fastForwardToRunnerTurn(newGame(testSetup()));
    s = { ...s, runner: { ...s.runner, credits: 20 } };
    const pantograph = putInHand(s, "runner", "30023"); // console
    const carnivore = putInHand(pantograph.state, "runner", "30003"); // console
    s = apply(carnivore.state, { type: "click-install", cardId: pantograph.cardId }).state;
    expect(s.runner.rig.hardware).toContain(pantograph.cardId);

    const second = apply(s, { type: "click-install", cardId: carnivore.cardId });
    expect(second.error?.message).toBe("Limit 1 console per player");
    expect(legalActions(s, "runner")).not.toContainEqual({ type: "click-install", cardId: carnivore.cardId });
  });
});
