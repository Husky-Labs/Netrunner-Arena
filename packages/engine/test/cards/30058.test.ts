import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

function installAlone() {
  let state = newGame(testSetup());
  state = { ...state, corp: { ...state.corp, credits: 20 } };
  const placed = putInHand(state, "corp", "30058");
  const installed = apply(placed.state, { type: "click-install", cardId: placed.cardId, destination: { newRemote: true } });
  if (installed.error) throw new Error(installed.error.message);
  const rezzed = apply(installed.state, { type: "rez", cardId: placed.cardId }).state;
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
  const rezzed = apply(installed.state, { type: "rez", cardId: placed.cardId }).state;
  const remoteId = Object.keys(rezzed.corp.servers).find((k) => k.startsWith("remote-"))!;
  const agendaCard = putInHand(rezzed, "corp", "30067");
  const installedAgenda = apply(agendaCard.state, { type: "click-install", cardId: agendaCard.cardId, destination: { serverId: remoteId as never } });
  if (installedAgenda.error) throw new Error(installedAgenda.error.message);
  const s = fastForwardToRunnerTurn(installedAgenda.state);
  return { state: s, remoteId: remoteId as never };
}

describe("30058 AMAZE Amusements", () => {
  it("gives the Runner 2 tags if they stole an agenda from this server this run", () => {
    const { state, remoteId } = installWithAgenda();
    let s = apply(state, { type: "run", serverId: remoteId }).state;
    s = apply(s, { type: "continue-movement" }).state;
    const tagsBefore = s.runner.tags;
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
});
