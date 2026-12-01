import { describe, expect, it } from "vitest";
import { toastPlacement } from "./toastPlacement";

describe("toastPlacement", () => {
  it("isn't drawn with no run on, where the AI's moves are captioned and recapped instead", () => {
    expect(toastPlacement(false)).toBeNull();
  });

  // #114: the run scene's side panel — subroutines, breakers and their break
  // buttons — is at the right edge, vertically centered, so the stack can't
  // stay there while a run is on.
  it("moves to the bottom-left during a run, clear of the scene's side panel", () => {
    const { className, slideFrom, maxVisible } = toastPlacement(true)!;
    // The strip between the hand and the foot of the front gate fits two.
    expect(maxVisible).toBe(2);
    expect(className).toContain("left-3");
    expect(className).not.toContain("right-3");
    expect(className).not.toContain("top-1/2");
    // Above the hand's band, so it doesn't cover your readout or hand either.
    expect(className).toContain("var(--bottom-reserve");
    expect(slideFrom).toBeLessThan(0);
  });

  it("sits under the run's header on a compact table, where the bottom strip holds the panel and breakers", () => {
    const { className, maxVisible } = toastPlacement(true, true)!;
    expect(className).toContain("var(--top-band");
    expect(maxVisible).toBe(1);
  });
});
