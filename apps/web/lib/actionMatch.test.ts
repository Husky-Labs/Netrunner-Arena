import type { InstanceId, PlayerView } from "@netrunner/engine";
import { describe, expect, it } from "vitest";
import { cardPickerOptions, offTablePromptCardIds, promptChoosesFromPile } from "./actionMatch";

/** A `choose-card` prompt over `count` cards sitting in R&D — not drawn on the table, so none are individually clickable. */
function rdSearchView(count: number, optional = true): PlayerView {
  const ids = Array.from({ length: count }, (_, i) => `c-rd-${i}` as InstanceId);
  const cards = Object.fromEntries(ids.map((id, i) => [id, { id, code: String(i), zone: { kind: "rd" } }]));
  const options: { id: string; label: string; effect: unknown }[] = ids.map((id, i) => ({ id, label: `Card ${i}`, effect: {} }));
  if (optional) options.push({ id: "done", label: "Done", effect: {} });
  return {
    viewer: "corp",
    cards,
    pendingPrompt: { player: "corp", kind: "choose-card", options, min: 1, max: 1, source: null },
  } as unknown as PlayerView;
}

describe("cardPickerOptions", () => {
  it("switches to a picker once a choose-card prompt has more than 8 card options", () => {
    const options = cardPickerOptions(rdSearchView(26));
    expect(options).not.toBeNull();
    expect(options).toHaveLength(26);
  });

  it("excludes the synthetic 'done' option from the picker's cards", () => {
    const options = cardPickerOptions(rdSearchView(9))!;
    expect(options.some((o) => o.id === "done")).toBe(false);
  });

  it("keeps the button row (returns null) for short lists", () => {
    expect(cardPickerOptions(rdSearchView(3))).toBeNull();
  });

  it("keeps the button row when some options are already visible on the table", () => {
    const view = rdSearchView(10);
    const onTableId = "c-hand-0" as InstanceId;
    view.cards[onTableId] = { id: onTableId, code: "1", zone: { kind: "hq" } } as never;
    (view.pendingPrompt!.options as { id: string; label: string; effect: unknown }[]).push({ id: onTableId, label: "A hand card", effect: {} });
    expect(cardPickerOptions(view)).toBeNull();
  });

  it("ignores prompts that aren't the viewer's own", () => {
    const view = rdSearchView(26);
    view.pendingPrompt = { ...view.pendingPrompt!, player: "runner" };
    expect(cardPickerOptions(view)).toBeNull();
  });

  it("ignores non-card prompt kinds", () => {
    const view = rdSearchView(26);
    view.pendingPrompt = { ...view.pendingPrompt!, kind: "discard-to-hand-size" };
    expect(cardPickerOptions(view)).toBeNull();
  });
});

/** The Runner's Mutual Favor prompt: one option per icebreaker in their own stack. */
function stackSearchView(): PlayerView {
  const ids = ["c-stack-0", "c-stack-1"] as InstanceId[];
  const cards = Object.fromEntries(ids.map((id, i) => [id, { id, code: String(i), zone: { kind: "stack" } }]));
  const options = ids.map((id, i) => ({ id, label: `Breaker ${i}`, effect: {} }));
  return {
    viewer: "runner",
    cards,
    pendingPrompt: { player: "runner", kind: "effect-choice", options, min: 1, max: 1, source: null },
  } as unknown as PlayerView;
}

describe("offTablePromptCardIds", () => {
  it("lists face-up options that aren't drawn on the table, like a stack search", () => {
    expect([...offTablePromptCardIds(stackSearchView())]).toEqual(["c-stack-0", "c-stack-1"]);
  });

  it("leaves out cards on the table, hidden cards and options that aren't cards", () => {
    const view = stackSearchView();
    view.cards["c-grip-0" as InstanceId] = { id: "c-grip-0", code: "9", zone: { kind: "grip" } } as never;
    view.cards["c-rd-0" as InstanceId] = { id: "c-rd-0", code: null, zone: { kind: "rd" } } as never;
    (view.pendingPrompt!.options as { id: string; label: string; effect: unknown }[]).push(
      { id: "c-grip-0", label: "A grip card", effect: {} },
      { id: "c-rd-0", label: "a card", effect: {} },
      { id: "done", label: "Done", effect: {} },
    );
    expect([...offTablePromptCardIds(view)]).toEqual(["c-stack-0", "c-stack-1"]);
  });

  it("ignores prompts that aren't the viewer's own", () => {
    const view = stackSearchView();
    view.pendingPrompt = { ...view.pendingPrompt!, player: "corp" };
    expect(offTablePromptCardIds(view).size).toBe(0);
  });
});

/** A prompt for `player` offering one card from the Heap. */
function heapChoiceView(player: "runner" | "corp"): PlayerView {
  const id = "c-heap-0" as InstanceId;
  return {
    viewer: "runner",
    cards: { [id]: { id, code: "1", zone: { kind: "heap" } } },
    pendingPrompt: { player, kind: "choose-card", options: [{ id, label: "A heap card", effect: {} }], min: 1, max: 1, source: null },
  } as unknown as PlayerView;
}

describe("promptChoosesFromPile", () => {
  it("is true only for the pile the viewer's prompt offers cards from", () => {
    const view = heapChoiceView("runner");
    expect(promptChoosesFromPile(view, "heap")).toBe(true);
    expect(promptChoosesFromPile(view, "archives")).toBe(false);
  });

  it("is false without a prompt, or for the opponent's prompt", () => {
    expect(promptChoosesFromPile({ ...heapChoiceView("runner"), pendingPrompt: null }, "heap")).toBe(false);
    expect(promptChoosesFromPile(heapChoiceView("corp"), "heap")).toBe(false);
  });
});
