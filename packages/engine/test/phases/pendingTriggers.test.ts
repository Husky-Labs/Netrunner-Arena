import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import type { ServerId } from "../../src/state/ids.js";
import { finishInstall, installedId, putInHand, testSetup } from "../helpers/testGame.js";
import { fastForwardToRunnerTurn } from "../helpers/runScenario.js";

/**
 * A remote holding an agenda and an unrezzed Manegarm Skunkworks (trash
 * cost 3); the Runner has Pantograph installed, Leech in the grip, and
 * plenty of credits. Breaching it steals the agenda — Pantograph wants to
 * offer an install — and then needs a trash decision on Manegarm.
 */
function stealThenTrashDecision() {
  let state = newGame(testSetup());
  state = { ...state, corp: { ...state.corp, credits: 20 } };
  const agenda = putInHand(state, "corp", "30067"); // Offworld Office
  const installedAgenda = apply(agenda.state, { type: "click-install", cardId: agenda.cardId, destination: { newRemote: true } });
  let s = installedAgenda.state;
  const remoteId = Object.keys(s.corp.servers).find((k) => k.startsWith("remote-"))! as ServerId;
  const upgrade = putInHand(s, "corp", "30042");
  const installedUpgrade = apply(upgrade.state, { type: "click-install", cardId: upgrade.cardId, destination: { serverId: remoteId } });
  s = finishInstall(installedUpgrade.state);

  s = fastForwardToRunnerTurn(s);
  s = { ...s, corp: { ...s.corp, credits: 0 } }; // nothing to rez as the Runner approaches
  s = { ...s, runner: { ...s.runner, credits: 20 } };
  const pantograph = putInHand(s, "runner", "30023");
  s = apply(pantograph.state, { type: "click-install", cardId: pantograph.cardId }).state;
  const leech = putInHand(s, "runner", "30008");
  s = leech.state;

  s = apply(s, { type: "run", serverId: remoteId }).state;
  let breached = apply(s, { type: "continue-movement" });
  // Two cards in the root, so the breach asks which to access first (#81).
  // Take the agenda, the one it reached first before it asked; the steal's
  // own events belong to this breach either way.
  if (breached.state.pendingPrompt?.kind === "access-order") {
    const first = (breached.state.pendingPrompt.options as { id: string }[])[0]!.id;
    const answered = apply(breached.state, { type: "resolve-prompt", optionId: first });
    breached = { ...answered, events: [...breached.events, ...answered.events] };
  }
  return { breached, agendaId: installedId(installedAgenda), upgradeId: installedId(installedUpgrade), leechId: leech.cardId };
}

describe("triggers that would ask something while another prompt is up", () => {
  it("wait behind it instead of replacing it", () => {
    const { breached, upgradeId } = stealThenTrashDecision();
    expect(breached.events.some((e) => e.kind === "stolen")).toBe(true);
    expect(breached.state.pendingPrompt?.kind).toBe("access-trash-decision");
    expect(breached.state.pendingPrompt?.source).toBe(upgradeId);
    expect(breached.state.pendingTriggers.length).toBeGreaterThan(0);
  });

  it("resolve once that prompt is answered", () => {
    const { breached, leechId } = stealThenTrashDecision();
    const creditsBefore = breached.state.runner.credits;
    const skipped = apply(breached.state, { type: "resolve-prompt", optionId: "skip" });
    expect(skipped.error).toBeUndefined();
    expect(skipped.state.pendingTriggers).toEqual([]);
    expect(skipped.state.runner.credits).toBe(creditsBefore + 1); // Pantograph's credit
    expect(skipped.state.pendingPrompt?.kind).toBe("effect-choice");
    expect((skipped.state.pendingPrompt!.options as { id: string }[]).map((o) => o.id)).toContain(leechId);
  });
});
