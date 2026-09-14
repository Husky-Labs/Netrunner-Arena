import { describe, expect, it } from "vitest";
import { CONFIRM_ARMING_MS, CONFIRM_TIMEOUT_MS, confirmPhase, msUntilConfirmPhaseChange, pressConfirm } from "./confirmClick";

describe("pressConfirm", () => {
  it("asks for confirmation on the first press", () => {
    expect(pressConfirm(null, 1000)).toEqual({ pending: { askedAt: 1000 }, confirmed: false });
  });

  it("ignores the second press of a double-click", () => {
    const first = pressConfirm(null, 1000);
    const second = pressConfirm(first.pending, 1150);
    expect(second).toEqual({ pending: { askedAt: 1000 }, confirmed: false });
    // A third quick press is ignored too: the arming delay runs from the first press.
    expect(pressConfirm(second.pending, 1000 + CONFIRM_ARMING_MS - 1).confirmed).toBe(false);
  });

  it("confirms on a deliberate second press once armed", () => {
    const first = pressConfirm(null, 1000);
    expect(pressConfirm(first.pending, 1000 + CONFIRM_ARMING_MS)).toEqual({ pending: null, confirmed: true });
    expect(pressConfirm(first.pending, 1900)).toEqual({ pending: null, confirmed: true });
  });

  it("asks again, rather than confirming, once the confirmation has lapsed", () => {
    const at = 1000 + CONFIRM_TIMEOUT_MS;
    expect(pressConfirm({ askedAt: 1000 }, at)).toEqual({ pending: { askedAt: at }, confirmed: false });
  });
});

describe("confirmPhase", () => {
  it("is arming, then armed, then idle again after the timeout", () => {
    const pending = { askedAt: 1000 };
    expect(confirmPhase(null, 1000)).toBe("idle");
    expect(confirmPhase(pending, 1000)).toBe("arming");
    expect(confirmPhase(pending, 1000 + CONFIRM_ARMING_MS - 1)).toBe("arming");
    expect(confirmPhase(pending, 1000 + CONFIRM_ARMING_MS)).toBe("armed");
    expect(confirmPhase(pending, 1000 + CONFIRM_TIMEOUT_MS - 1)).toBe("armed");
    expect(confirmPhase(pending, 1000 + CONFIRM_TIMEOUT_MS)).toBe("idle");
  });
});

describe("msUntilConfirmPhaseChange", () => {
  it("counts down to arming, then to the timeout, then stops", () => {
    const pending = { askedAt: 1000 };
    expect(msUntilConfirmPhaseChange(null, 1000)).toBeNull();
    expect(msUntilConfirmPhaseChange(pending, 1100)).toBe(CONFIRM_ARMING_MS - 100);
    expect(msUntilConfirmPhaseChange(pending, 1000 + CONFIRM_ARMING_MS)).toBe(CONFIRM_TIMEOUT_MS - CONFIRM_ARMING_MS);
    expect(msUntilConfirmPhaseChange(pending, 1000 + CONFIRM_TIMEOUT_MS)).toBeNull();
  });
});
