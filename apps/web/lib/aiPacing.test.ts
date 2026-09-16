import type { Action, InstanceId } from "@netrunner/engine";
import { describe, expect, it } from "vitest";
import { aiLeadMs, aiStepHoldMs, scaleForSpeed } from "./aiPacing";

const CARD = "c-1" as InstanceId;

describe("AI pacing", () => {
  const outsideRun = { revealed: false, inRun: false };

  it("holds a move with a card to show longest, a click with nothing to show less, and bookkeeping least", () => {
    const revealed = aiStepHoldMs({ type: "rez", cardId: CARD }, { revealed: true, inRun: false }, "normal");
    const click = aiStepHoldMs({ type: "click-credit" }, outsideRun, "normal");
    const install = aiStepHoldMs({ type: "click-install", cardId: CARD }, outsideRun, "normal");
    const prompt = aiStepHoldMs({ type: "resolve-prompt", optionId: "keep" }, outsideRun, "normal");
    expect(revealed).toBeGreaterThan(click);
    expect(install).toBe(click);
    expect(click).toBeGreaterThan(prompt);
  });

  it("gives every move at least a second on screen at normal speed, except bookkeeping", () => {
    const actions: Action[] = [{ type: "click-credit" }, { type: "click-draw" }, { type: "click-advance", cardId: CARD }, { type: "run", serverId: "hq" }];
    for (const action of actions) {
      expect(aiStepHoldMs(action, outsideRun, "normal")).toBeGreaterThanOrEqual(1000);
    }
  });

  it("paces a run's moves the same, whatever they are: the run scene has its own camera to wait on", () => {
    const inRun = { revealed: true, inRun: true };
    expect(aiStepHoldMs({ type: "rez", cardId: CARD }, inRun, "normal")).toBe(aiStepHoldMs({ type: "no-rez" }, inRun, "normal"));
  });

  it("scales every wait by the speed picked", () => {
    expect(scaleForSpeed(1000, "slow")).toBeGreaterThan(1000);
    expect(scaleForSpeed(1000, "normal")).toBe(1000);
    expect(scaleForSpeed(1000, "fast")).toBeLessThan(1000);
    expect(aiStepHoldMs({ type: "click-credit" }, outsideRun, "fast")).toBeLessThan(aiStepHoldMs({ type: "click-credit" }, outsideRun, "slow"));
  });

  it("waits out the turn banner before the AI's first move of its turn", () => {
    expect(aiLeadMs(true, "normal")).toBeGreaterThan(aiLeadMs(false, "normal"));
  });
});
