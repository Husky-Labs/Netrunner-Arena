import type { InstanceId, PlayerView } from "@netrunner/engine";
import { describe, expect, it } from "vitest";
import { cardPickerOptions, handPickPrompt, handPicks, offTablePromptCardIds, promptChoosesFromPile, toggleHandPick } from "./actionMatch";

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
    (view.pendingPrompt!.options as unknown as { id: string; label: string; effect: unknown }[]).push({ id: onTableId, label: "A hand card", effect: {} });
    expect(cardPickerOptions(view)).toBeNull();
  });

  it("ignores prompts that aren't the viewer's own", () => {
    const view = rdSearchView(26);
    view.pendingPrompt = { ...view.pendingPrompt!, player: "runner" };
    expect(cardPickerOptions(view)).toBeNull();
  });

  it("ignores non-card prompt kinds", () => {
    const view = rdSearchView(26);
    view.pendingPrompt = { ...view.pendingPrompt!, kind: "discard-to-hand-size" } as never;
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
    (view.pendingPrompt!.options as unknown as { id: string; label: string; effect: unknown }[]).push(
      { id: "c-grip-0", label: "A grip card", effect: {} },
      { id: "c-rd-0", label: "a card", effect: {} },
      { id: "done", label: "Done", effect: {} }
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

describe("hand picks", () => {
  const a = "c-a" as InstanceId;
  const b = "c-b" as InstanceId;
  const c = "c-c" as InstanceId;

  it("picks, unpicks, and replaces the oldest pick once enough are picked", () => {
    expect(toggleHandPick([], a, 2)).toEqual([a]);
    expect(toggleHandPick([a, b], a, 2)).toEqual([b]);
    expect(toggleHandPick([a, b], c, 2)).toEqual([b, c]);
    expect(toggleHandPick([a], b, 1)).toEqual([b]);
  });

  const inGrip = (ids: InstanceId[]) => Object.fromEntries(ids.map((id) => [id, { id, code: "1", zone: { kind: "grip" } }]));

  it("keeps only picks the discard prompt still offers, up to what it owes", () => {
    const discard = (options: InstanceId[], max: number) =>
      ({
        viewer: "runner",
        cards: inGrip([a, b, c]),
        pendingPrompt: { player: "runner", kind: "discard-to-hand-size", options, min: 1, max, source: null },
      }) as unknown as PlayerView;
    expect(handPicks(discard([a, b], 2), [a, c, b])).toEqual([a, b]);
    expect(handPicks(discard([a, b, c], 1), [c, a])).toEqual([c]);
    expect(handPickPrompt(discard([a, b], 2))).toMatchObject({ kind: "discard", limit: 2, exact: true });
    expect(handPicks(rdSearchView(3), [a])).toEqual([]);
    expect(handPickPrompt(rdSearchView(3))).toBeNull();
  });

  /** Longevity Serum's "trash any number of cards from HQ", with `extra` options that aren't in HQ. */
  const serumView = (extra: { id: string; zone: string }[] = []) => {
    const cards = Object.fromEntries([
      ...[a, b].map((id) => [id, { id, code: "1", zone: { kind: "hq" } }]),
      ...extra.map(({ id, zone }) => [id, { id, code: "2", zone: { kind: zone } }]),
    ]);
    const options = [...[a, b, ...extra.map((e) => e.id)].map((id) => ({ id, label: "Card", effect: {} })), { id: "done", label: "Done", effect: {} }];
    return {
      viewer: "corp",
      cards,
      pendingPrompt: { player: "corp", kind: "choose-card", options, min: 1, max: 1, source: null, cardAction: "trash", picksLeft: 99 },
    } as unknown as PlayerView;
  };

  it("lets a choice from HQ pick up to as many hand cards as it may still ask for", () => {
    expect(handPickPrompt(serumView())).toEqual({
      kind: "choose",
      costOf: null,
      cards: new Set([a, b]),
      limit: 2,
      exact: false,
      cardAction: "trash",
      finishesOnCommit: true,
    });
    expect(handPicks(serumView(), [b, c, a])).toEqual([b, a]);
  });

  it("doesn't finish a choice on commit while it offers cards outside the hand", () => {
    const pick = handPickPrompt(serumView([{ id: "c-arc", zone: "archives" }]))!;
    expect([...pick.cards]).toEqual([a, b]);
    expect(pick.finishesOnCommit).toBe(false);
  });

  it("has no hand picks for the opponent's prompt", () => {
    expect(handPickPrompt({ ...serumView(), viewer: "runner" } as PlayerView)).toBeNull();
  });
});
