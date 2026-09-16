import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { finishInstall, installedId, putInHand, testSetup } from "../helpers/testGame.js";
import { accessInRootOrder, fastForwardToRunnerTurn } from "../helpers/runScenario.js";

function installAlone() {
  let state = newGame(testSetup());
  state = { ...state, corp: { ...state.corp, credits: 20 } };
  const placed = putInHand(state, "corp", "30058");
  const installed = apply(placed.state, { type: "click-install", cardId: placed.cardId, destination: { newRemote: true } });
  if (installed.error) throw new Error(installed.error.message);
  const rezzed = apply(installed.state, { type: "rez", cardId: installedId(installed) }).state;
  const remoteId = Object.keys(rezzed.corp.servers).find((k) => k.startsWith("remote-"))!;
  const s = fastForwardToRunnerTurn(rezzed);
  return { state: s, remoteId: remoteId as never };
}

function installWithAgenda() {
  let state = newGame(testSetup());
  state = { ...state, corp: { ...state.corp, credits: 20 } };
  const placed = putInHand(state, "corp", "30058");
  const installed = apply(placed.state, { type: "click-install", cardId: placed.cardId, destination: { newRemote: true } });
  if (installed.error) throw new Error(installed.error.message);
  const amazeId = installedId(installed);
  const rezzed = apply(installed.state, { type: "rez", cardId: amazeId }).state;
  const remoteId = Object.keys(rezzed.corp.servers).find((k) => k.startsWith("remote-"))!;
  const agendaCard = putInHand(rezzed, "corp", "30067");
  const installedAgenda = apply(agendaCard.state, { type: "click-install", cardId: agendaCard.cardId, destination: { serverId: remoteId as never } });
  if (installedAgenda.error) throw new Error(installedAgenda.error.message);
  const s = fastForwardToRunnerTurn(finishInstall(installedAgenda.state));
  return { state: s, remoteId: remoteId as never, amazeId };
}

/** AMAZE Amusements alone in one remote, an unrelated agenda alone in a second remote — for testing that AMAZE's effect doesn't leak into an unrelated later run once it's gone. */
function installAmazeAndAgendaInSeparateRemotes() {
  let state = newGame(testSetup());
  state = { ...state, corp: { ...state.corp, credits: 20 } };
  const amaze = putInHand(state, "corp", "30058");
  const installedAmaze = apply(amaze.state, { type: "click-install", cardId: amaze.cardId, destination: { newRemote: true } });
  let s = apply(installedAmaze.state, { type: "rez", cardId: installedId(installedAmaze) }).state;
  const amazeServer = Object.keys(s.corp.servers).find((k) => k.startsWith("remote-"))!;

  const agenda = putInHand(s, "corp", "30067");
  const installedAgenda = apply(agenda.state, { type: "click-install", cardId: agenda.cardId, destination: { newRemote: true } });
  if (installedAgenda.error) throw new Error(installedAgenda.error.message);
  s = installedAgenda.state;
  const agendaServer = Object.keys(s.corp.servers).find((k) => k.startsWith("remote-") && k !== amazeServer)!;

  s = fastForwardToRunnerTurn(s);
  return { state: s, amazeServer: amazeServer as never, agendaServer: agendaServer as never };
}

describe("30058 AMAZE Amusements", () => {
  it("gives the Runner 2 tags if they stole an agenda from this server this run", () => {
    const { state, remoteId } = installWithAgenda();
    let s = apply(state, { type: "run", serverId: remoteId }).state;
    s = apply(s, { type: "continue-movement" }).state;
    const tagsBefore = s.runner.tags;
    s = accessInRootOrder(s); // two cards in the root: take AMAZE first, as before
    s = apply(s, { type: "resolve-prompt", optionId: "skip" }).state; // decline to trash AMAZE Amusements; the agenda is still accessed (mandatory steal)
    expect(s.run).toBeNull();
    expect(s.runner.tags).toBe(tagsBefore + 2);
  });

  it("does not give tags on a run where no agenda was present to steal", () => {
    const { state, remoteId } = installAlone();
    let s = apply(state, { type: "run", serverId: remoteId }).state;
    s = apply(s, { type: "continue-movement" }).state;
    const tagsBefore = s.runner.tags;
    s = apply(s, { type: "resolve-prompt", optionId: "skip" }).state;
    expect(s.run).toBeNull();
    expect(s.runner.tags).toBe(tagsBefore);
  });

  it("still gives 2 tags ('Persistent') when the Runner trashes AMAZE mid-access, in the same run it steals the agenda", () => {
    const { state, remoteId, amazeId } = installWithAgenda();
    let s = apply(state, { type: "run", serverId: remoteId }).state;
    s = apply(s, { type: "continue-movement" }).state;
    const tagsBefore = s.runner.tags;
    // AMAZE is accessed first (installed before the agenda); trash it mid-access.
    s = accessInRootOrder(s);
    expect(s.pendingPrompt?.source).toBe(amazeId);
    s = apply(s, { type: "resolve-prompt", optionId: "trash" }).state;
    expect(s.cards[amazeId]!.zone.kind).toBe("archives");
    // The agenda access/steal that follows is mandatory, no prompt.
    expect(s.run).toBeNull();
    expect(s.runner.tags).toBe(tagsBefore + 2);
  });

  it("does not tag an unrelated later run once AMAZE is already gone", () => {
    const { state, amazeServer, agendaServer } = installAmazeAndAgendaInSeparateRemotes();
    let s = apply(state, { type: "run", serverId: amazeServer }).state;
    s = apply(s, { type: "continue-movement" }).state;
    s = apply(s, { type: "resolve-prompt", optionId: "trash" }).state; // trash AMAZE; no agenda in this run
    expect(s.run).toBeNull();
    const tagsAfterFirstRun = s.runner.tags;

    s = apply(s, { type: "run", serverId: agendaServer }).state;
    s = apply(s, { type: "continue-movement" }).state; // steals the unrelated agenda automatically
    expect(s.run).toBeNull();
    expect(s.runner.tags).toBe(tagsAfterFirstRun);
  });
});
