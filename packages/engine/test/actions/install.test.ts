import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { legalActions } from "../../src/actions/legal.js";
import { newGame, type GameState } from "../../src/state/game.js";
import type { ServerId } from "../../src/state/ids.js";
import { moveCard } from "../../src/state/zones.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";
import { installedId, putInHand, testSetup } from "../helpers/testGame.js";

function findRemoteId(servers: Record<string, unknown>): ServerId {
  const id = Object.keys(servers).find((key) => key.startsWith("remote-"));
  if (!id) throw new Error("expected a remote server to exist");
  return id as ServerId;
}

function answer(state: GameState, optionId: string): GameState {
  const result = apply(state, { type: "resolve-prompt", optionId });
  expect(result.error).toBeUndefined();
  return result.state;
}

function promptOptionIds(state: GameState): string[] {
  return (state.pendingPrompt?.options ?? []).map((option) => (option as { id: string }).id);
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
    // Facedown out of HQ, it goes on the table under a new id (state/hiddenIds.ts).
    const iceId = installedId(result);
    expect(iceId).not.toBe(cardId);
    expect(result.state.cards[cardId]).toBeUndefined();
    expect(result.state.corp.servers[remoteId]!.ice).toEqual([iceId]);
    const card = result.state.cards[iceId]!;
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

    const first = apply(s, { type: "click-install", cardId: palisade.cardId, destination: { serverId: "hq" } });
    s = first.state;
    expect(s.corp.credits).toBe(10);
    const second = apply(s, { type: "click-install", cardId: tithe.cardId, destination: { serverId: "hq" } });
    s = answer(second.state, "done");
    expect(s.corp.credits).toBe(9);
    const third = apply(s, { type: "click-install", cardId: ping.cardId, destination: { serverId: "hq" } });
    s = answer(third.state, "done");
    expect(s.corp.credits).toBe(7);
    expect(s.corp.servers.hq!.ice).toEqual([first, second, third].map(installedId));
  });

  it("charges ice only for the ice still protecting the server once the Corp is done trashing", () => {
    const base = newGame(testSetup());
    let s = { ...base, corp: { ...base.corp, credits: 10 } };
    const palisade = putInHand(s, "corp", "30072");
    const tithe = putInHand(palisade.state, "corp", "30073");
    const ping = putInHand(tithe.state, "corp", "30055");
    const first = apply(ping.state, { type: "click-install", cardId: palisade.cardId, destination: { serverId: "hq" } });
    const second = apply(first.state, { type: "click-install", cardId: tithe.cardId, destination: { serverId: "hq" } });
    s = answer(second.state, "done");
    expect(s.corp.credits).toBe(9);
    const palisadeId = installedId(first);
    const titheId = installedId(second);

    const third = apply(s, { type: "click-install", cardId: ping.cardId, destination: { serverId: "hq" } });
    s = third.state;
    expect(promptOptionIds(s)).toEqual([palisadeId, titheId, "done"]);
    expect(s.corp.credits).toBe(9); // nothing paid until the trashing is done
    s = answer(s, palisadeId);
    expect(promptOptionIds(s)).toEqual([titheId, "done"]);
    s = answer(s, "done");
    expect(s.corp.credits).toBe(8);
    expect(s.corp.servers.hq!.ice).toEqual([titheId, installedId(third)]);
    expect(s.corp.archivesFaceDown).toEqual([palisadeId]);
  });

  it("installs assets and upgrades without paying their rez cost", () => {
    const base = newGame(testSetup());
    const nico = putInHand(base, "corp", "30037"); // Nico Campaign, rez cost 2
    const manegarm = putInHand(nico.state, "corp", "30042"); // Manegarm Skunkworks, rez cost 2
    const nicoInstall = apply(manegarm.state, { type: "click-install", cardId: nico.cardId, destination: { newRemote: true } });
    const remoteId = findRemoteId(nicoInstall.state.corp.servers);
    const manegarmInstall = apply(nicoInstall.state, { type: "click-install", cardId: manegarm.cardId, destination: { serverId: remoteId } });
    const s = manegarmInstall.state;
    expect(s.corp.credits).toBe(base.corp.credits);
    expect(s.corp.servers[remoteId]!.root).toEqual([installedId(nicoInstall), installedId(manegarmInstall)]);
  });

  it("replaces the asset in a remote's root when an agenda is installed there (CR §8.5.6)", () => {
    const base = newGame(testSetup());
    const nico = putInHand(base, "corp", "30037");
    const offworld = putInHand(nico.state, "corp", "30067"); // an agenda
    const nicoInstall = apply(offworld.state, { type: "click-install", cardId: nico.cardId, destination: { newRemote: true } });
    const nicoId = installedId(nicoInstall);
    let s = nicoInstall.state;
    const remoteId = findRemoteId(s.corp.servers);
    const install = { type: "click-install", cardId: offworld.cardId, destination: { serverId: remoteId } } as const;
    // One action for the server, not one per set of cards to trash.
    expect(legalActions(s, "corp").filter((a) => a.type === "click-install" && a.cardId === offworld.cardId)).toEqual([
      install,
      { type: "click-install", cardId: offworld.cardId, destination: { newRemote: true } },
    ]);

    const result = apply(s, install);
    expect(result.error).toBeUndefined();
    s = result.state;
    // Nico Campaign had to go, and nothing else is in the server to ask about.
    expect(s.pendingPrompt).toBeNull();
    expect(s.corp.servers[remoteId]!.root).toEqual([installedId(result)]);
    expect(s.corp.archivesFaceDown).toEqual([nicoId]);
    expect(result.events).toContainEqual({ kind: "trashed", side: "corp", cardId: nicoId, by: "corp" });
  });

  it("doesn't ask about trashing when installing into a server's root, where trashing lowers no cost", () => {
    const base = newGame(testSetup());
    const manegarm = putInHand(base, "corp", "30042"); // Manegarm Skunkworks, an upgrade
    const nico = putInHand(manegarm.state, "corp", "30037");
    const manegarmInstall = apply(nico.state, { type: "click-install", cardId: manegarm.cardId, destination: { newRemote: true } });
    const manegarmId = installedId(manegarmInstall);
    const remoteId = findRemoteId(manegarmInstall.state.corp.servers);
    const nicoInstall = apply(manegarmInstall.state, { type: "click-install", cardId: nico.cardId, destination: { serverId: remoteId } });
    const s = nicoInstall.state;

    expect(s.pendingPrompt).toBeNull();
    expect(s.corp.servers[remoteId]!.root).toEqual([manegarmId, installedId(nicoInstall)]);
  });

  it("sends a rezzed card to Archives faceup and an unrezzed one facedown", () => {
    const base = newGame(testSetup());
    // Enough clicks that the turn doesn't end and ask for a discard.
    const nico = putInHand({ ...base, corp: { ...base.corp, clicks: 5, credits: 10 } }, "corp", "30037");
    const palisade = putInHand(nico.state, "corp", "30072");
    const offworld = putInHand(palisade.state, "corp", "30067");
    const tithe = putInHand(offworld.state, "corp", "30073");
    const nicoInstall = apply(tithe.state, { type: "click-install", cardId: nico.cardId, destination: { newRemote: true } });
    const nicoId = installedId(nicoInstall);
    const remoteId = findRemoteId(nicoInstall.state.corp.servers);
    const palisadeInstall = apply(nicoInstall.state, { type: "click-install", cardId: palisade.cardId, destination: { serverId: remoteId } });
    const palisadeId = installedId(palisadeInstall);
    let s = palisadeInstall.state;
    s = { ...s, cards: { ...s.cards, [nicoId]: { ...s.cards[nicoId]!, rezzed: true } } };

    const offworldInstall = apply(s, { type: "click-install", cardId: offworld.cardId, destination: { serverId: remoteId } });
    s = offworldInstall.state;
    expect(s.corp.archivesFaceUp).toEqual([nicoId]);
    s = answer(apply(s, { type: "click-install", cardId: tithe.cardId, destination: { serverId: remoteId } }).state, palisadeId);
    expect(s.corp.archivesFaceDown).toEqual([palisadeId]);
    const ice = s.corp.servers[remoteId]!.ice;
    expect(ice).toHaveLength(1);
    expect(s.cards[ice[0]!]!.code).toBe("30073");
    expect(s.corp.servers[remoteId]!.root).toEqual([installedId(offworldInstall)]);
  });

  it("offers only the ice already there when installing ice, and leaves the server as it was when the Corp trashes nothing", () => {
    const base = newGame(testSetup());
    // A fourth click, so the turn doesn't end and ask for a discard.
    const manegarm = putInHand({ ...base, corp: { ...base.corp, clicks: 4 } }, "corp", "30042");
    const palisade = putInHand(manegarm.state, "corp", "30072");
    const tithe = putInHand(palisade.state, "corp", "30073");
    const manegarmInstall = apply(tithe.state, { type: "click-install", cardId: manegarm.cardId, destination: { newRemote: true } });
    const manegarmId = installedId(manegarmInstall);
    const remoteId = findRemoteId(manegarmInstall.state.corp.servers);
    // The first ice finds only an upgrade there: nothing to ask.
    const palisadeInstall = apply(manegarmInstall.state, { type: "click-install", cardId: palisade.cardId, destination: { serverId: remoteId } });
    const palisadeId = installedId(palisadeInstall);
    let s = palisadeInstall.state;
    expect(s.pendingPrompt).toBeNull();
    const credits = s.corp.credits;

    s = apply(s, { type: "click-install", cardId: tithe.cardId, destination: { serverId: remoteId } }).state;
    expect(promptOptionIds(s)).toEqual([palisadeId, "done"]);
    s = answer(s, "done");
    expect(s.pendingPrompt).toBeNull();
    const server = s.corp.servers[remoteId]!;
    expect(server.ice).toHaveLength(2);
    expect(server.ice[0]).toBe(palisadeId);
    expect(s.cards[server.ice[1]!]!.code).toBe("30073");
    expect(server.root).toEqual([manegarmId]);
    expect(s.corp.archivesFaceUp).toEqual([]);
    expect(s.corp.archivesFaceDown).toEqual([]);
    expect(s.corp.credits).toBe(credits - 1); // one piece of ice was already protecting it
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
    expect(result.state.corp.servers[remoteId]!.root).toEqual([installedId(result)]);
    // Agendas have no install cost.
    expect(result.state.corp.credits).toBe(state.corp.credits);
  });

  it("destroys a remote once its last card is removed (spec §5.1)", () => {
    const base = newGame(testSetup());
    const placed = putInHand(base, "corp", "30067");
    const install = apply(placed.state, { type: "click-install", cardId: placed.cardId, destination: { newRemote: true } });
    const installed = install.state;
    const cardId = installedId(install);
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

  // #80: this used to be refused outright ("Limit 1 console per player"). CR
  // §10.1 handles the limit like uniqueness instead: the install is legal and
  // the older console is trashed at the checkpoint.
  it("replaces the installed console when the Runner installs another", () => {
    let s = fastForwardToRunnerTurn(newGame(testSetup()));
    s = { ...s, runner: { ...s.runner, credits: 20 } };
    const base = s.runner.memoryUnits.available;
    const pantograph = putInHand(s, "runner", "30023"); // console
    const carnivore = putInHand(pantograph.state, "runner", "30003"); // console
    s = apply(carnivore.state, { type: "click-install", cardId: pantograph.cardId }).state;
    expect(s.runner.rig.hardware).toContain(pantograph.cardId);
    expect(legalActions(s, "runner")).toContainEqual({ type: "click-install", cardId: carnivore.cardId });

    const second = apply(s, { type: "click-install", cardId: carnivore.cardId });
    expect(second.error).toBeUndefined();
    expect(second.state.runner.rig.hardware).toEqual([carnivore.cardId]);
    expect(second.state.runner.heap).toContain(pantograph.cardId);
    // One console's worth of memory, not two.
    expect(second.state.runner.memoryUnits.available).toBe(base + 1);
  });
});
