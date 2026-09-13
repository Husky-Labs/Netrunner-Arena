import type { InstanceId, PlayerView } from "@netrunner/engine";
import { describe, expect, it } from "vitest";
import { cardPickerOptions } from "./actionMatch";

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
