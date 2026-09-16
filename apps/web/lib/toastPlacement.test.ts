import { describe, expect, it } from "vitest";
import { toastPlacement } from "./toastPlacement";

describe("toastPlacement", () => {
  it("sits at the right edge, below the midline, with no run on", () => {
    expect(toastPlacement(false)).toEqual({ className: "right-3 top-1/2", slideFrom: 24, maxVisible: 3 });
  });

  // #114: the run scene's side panel — subroutines, breakers and their break
  // buttons — is at the right edge, vertically centered, so the stack can't
  // stay there while a run is on.
  it("moves to the bottom-left during a run, clear of the scene's side panel", () => {
    const { className, slideFrom, maxVisible } = toastPlacement(true);
    // The strip between the hand and the foot of the front gate fits two.
    expect(maxVisible).toBe(2);
    expect(className).toContain("left-3");
    expect(className).not.toContain("right-3");
    expect(className).not.toContain("top-1/2");
    // Above the hand's band, so it doesn't cover your readout or hand either.
    expect(className).toContain("var(--hand-visible");
    expect(slideFrom).toBeLessThan(0);
  });
});
