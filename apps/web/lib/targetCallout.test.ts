import { describe, expect, it } from "vitest";
import { CALLOUT_MAX_WIDTH, targetCallout } from "./targetCallout";

const viewport = { width: 1440, height: 900 };
const menu = { left: 528, top: 40, width: 384, height: 583 };

describe("targetCallout", () => {
  it("frames a target that's clear of the menu, or only clipped by it", () => {
    expect(targetCallout({ left: 975, top: 308, width: 141, height: 101 }, menu, viewport)).toBeNull();
    expect(targetCallout({ left: 890, top: 308, width: 141, height: 101 }, menu, viewport)).toBeNull();
    expect(targetCallout({ left: 812, top: 308, width: 141, height: 101 }, null, viewport)).toBeNull();
  });

  it("moves a target under the menu beside it, on the roomier side, level with the target", () => {
    expect(targetCallout({ left: 812, top: 308, width: 141, height: 101 }, menu, viewport)).toEqual({
      left: 528 - 16 - CALLOUT_MAX_WIDTH,
      top: 308,
      width: CALLOUT_MAX_WIDTH,
    });
    const offCenter = { ...menu, left: 200 };
    expect(targetCallout({ left: 300, top: 500, width: 141, height: 101 }, offCenter, viewport)).toEqual({ left: 600, top: 500, width: CALLOUT_MAX_WIDTH });
    expect(targetCallout({ left: 300, top: 700, width: 141, height: 101 }, { ...offCenter, height: 700 }, viewport)?.top).toBe(600);
  });

  it("keeps the frame when neither side has room for a readable card", () => {
    expect(
      targetCallout({ left: 150, top: 300, width: 100, height: 80 }, { left: 16, top: 40, width: 360, height: 500 }, { width: 400, height: 700 })
    ).toBeNull();
  });
});
