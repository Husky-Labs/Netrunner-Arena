import { describe, expect, it } from "vitest";
import { apply } from "../../src/actions/apply.js";
import { buildIceScenario } from "../helpers/runScenario.js";

function encounter() {
  const { state, iceIds, remoteId } = buildIceScenario(["30054"], "30008");
  const result = apply(state, { type: "run", serverId: remoteId });
  const rezzed = apply(result.state, { type: "rez", cardId: iceIds[0]! });
  return { state: rezzed.state, iceId: iceIds[0]! };
}

describe("30054 Funhouse", () => {
  it("offers a choice of taking a tag or ending the run when encountered", () => {
    const { state } = encounter();
    expect(state.pendingPrompt?.kind).toBe("effect-choice");
    expect(state.pendingPrompt?.player).toBe("runner");
    const options = state.pendingPrompt!.options as readonly { id: string }[];
    expect(options.map((o) => o.id).sort()).toEqual(["decline", "take-tag"]);
  });

  it("continues the encounter if the Runner takes the tag", () => {
    const { state } = encounter();
    const tagsBefore = state.runner.tags;
    const result = apply(state, { type: "resolve-prompt", optionId: "take-tag" });
    expect(result.error).toBeUndefined();
    expect(result.state.runner.tags).toBe(tagsBefore + 1);
    expect(result.state.run?.phase).toBe("encounter-ice");
  });

  it("ends the run if the Runner declines", () => {
    const { state } = encounter();
    const result = apply(state, { type: "resolve-prompt", optionId: "decline" });
    expect(result.error).toBeUndefined();
    expect(result.state.run).toBeNull();
  });

  it("subroutine gives a tag unless the Runner pays 4 credits", () => {
    const { state } = encounter();
    let s = apply(state, { type: "resolve-prompt", optionId: "take-tag" }).state;
    const rich = { ...s, runner: { ...s.runner, credits: 10 } };
    s = apply(rich, { type: "continue-encounter" }).state;
    expect(s.pendingPrompt?.kind).toBe("effect-choice-subroutine");
    const options = s.pendingPrompt!.options as readonly { id: string }[];
    expect(options.map((o) => o.id).sort()).toEqual(["pay", "take-tag"]);
  });

  it("subroutine only offers taking the tag if the Runner cannot pay", () => {
    const { state } = encounter();
    let s = apply(state, { type: "resolve-prompt", optionId: "take-tag" }).state;
    const poor = { ...s, runner: { ...s.runner, credits: 2 } };
    s = apply(poor, { type: "continue-encounter" }).state;
    const options = s.pendingPrompt!.options as readonly { id: string }[];
    expect(options.map((o) => o.id)).toEqual(["take-tag"]);
  });
});
