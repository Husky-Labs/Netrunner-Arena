import { asCardCode } from "@netrunner/data";
import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { newGame } from "../../src/state/game.js";
import { installedId, putInHand, testSetup } from "../helpers/testGame.js";

function withWeyland() {
  const setup = testSetup();
  return { ...setup, corp: { ...setup.corp, identityCode: asCardCode("30059") } };
}

describe("30059 Weyland Consortium: Built to Last", () => {
  it("gains 2 credits when advancing a card with no advancement counters yet", () => {
    const base = newGame(withWeyland());
    const fresh = { ...base, corp: { ...base.corp, credits: 10 } };
    const placed = putInHand(fresh, "corp", "30044"); // any agenda works as an advance target
    const installed = apply(placed.state, { type: "click-install", cardId: placed.cardId, destination: { newRemote: true } });
    const creditsBefore = installed.state.corp.credits;
    const result = apply(installed.state, { type: "click-advance", cardId: installedId(installed) });
    expect(result.error).toBeUndefined();
    // Paid 1 to advance, gained 2 from the trigger: net +1.
    expect(result.state.corp.credits).toBe(creditsBefore - 1 + 2);
  });

  it("does not gain credits advancing a card that already has counters", () => {
    const base = newGame(withWeyland());
    const fresh = { ...base, corp: { ...base.corp, credits: 10 } };
    const placed = putInHand(fresh, "corp", "30044");
    const installed = apply(placed.state, { type: "click-install", cardId: placed.cardId, destination: { newRemote: true } });
    const cardId = installedId(installed);
    const s = apply(installed.state, { type: "click-advance", cardId }).state; // first advance triggers the bonus
    const creditsBefore = s.corp.credits;
    const result = apply(s, { type: "click-advance", cardId }); // second advance should not
    expect(result.error).toBeUndefined();
    expect(result.state.corp.credits).toBe(creditsBefore - 1);
  });
});
