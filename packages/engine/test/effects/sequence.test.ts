import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { resolveEffect } from "../../src/effects/resolve.js";
import type { Effect } from "../../src/effects/types.js";
import { newGame } from "../../src/state/game.js";
import { view } from "../../src/state/view.js";
import { testSetup } from "../helpers/testGame.js";

const gain = (amount: number): Effect => ({ kind: "gainCredits", side: "corp", amount });
const ask = (options: { id: string; effect: Effect }[]): Effect => ({
  kind: "choice",
  side: "corp",
  options: options.map((o) => ({ ...o, label: o.id })),
});

describe("sequence steps after a prompt", () => {
  it("runs the steps after a choice once it's answered", () => {
    const base = newGame(testSetup());
    const credits = base.corp.credits;
    const effect: Effect = { kind: "sequence", effects: [ask([{ id: "one", effect: gain(1) }]), gain(10)] };

    const asked = resolveEffect(base, effect, {}).state;
    expect(asked.pendingPrompt).not.toBeNull();
    expect(asked.corp.credits).toBe(credits);

    const answered = apply(asked, { type: "resolve-prompt", optionId: "one" });
    expect(answered.error).toBeUndefined();
    expect(answered.state.pendingPrompt).toBeNull();
    expect(answered.state.corp.credits).toBe(credits + 11);
  });

  it("carries later steps through a choice that asks again, inner steps first", () => {
    const base = newGame(testSetup());
    const credits = base.corp.credits;
    const second = ask([{ id: "b", effect: gain(100) }]);
    const inner: Effect = { kind: "sequence", effects: [ask([{ id: "a", effect: second }]), gain(1)] };
    const effect: Effect = { kind: "sequence", effects: [inner, gain(10)] };

    let state = resolveEffect(base, effect, {}).state;
    state = apply(state, { type: "resolve-prompt", optionId: "a" }).state;
    expect(state.pendingPrompt?.options).toHaveLength(1);
    expect(state.corp.credits).toBe(credits);
    state = apply(state, { type: "resolve-prompt", optionId: "b" }).state;
    expect(state.pendingPrompt).toBeNull();
    expect(state.corp.credits).toBe(credits + 111);
  });

  it("resolves the chosen option with the context of the effect that asked", () => {
    const base = newGame(testSetup());
    const credits = base.runner.credits;
    const effect = ask([{ id: "gain", effect: { kind: "gainCreditsEqualToEventAccessCount", side: "runner" } }]);

    const asked = resolveEffect(base, effect, { eventAccessCount: 3 }).state;
    const answered = apply(asked, { type: "resolve-prompt", optionId: "gain" }).state;
    expect(answered.runner.credits).toBe(credits + 3);
  });

  it("keeps the prompt's resume bookkeeping out of view()", () => {
    const base = newGame(testSetup());
    const asked = resolveEffect(base, { kind: "sequence", effects: [ask([{ id: "one", effect: gain(1) }]), gain(10)] }, {}).state;
    expect(asked.pendingPrompt).toHaveProperty("resume");
    expect(view(asked, "corp").pendingPrompt).not.toHaveProperty("resume");
    expect(view(asked, "runner").pendingPrompt).not.toHaveProperty("resume");
  });
});
