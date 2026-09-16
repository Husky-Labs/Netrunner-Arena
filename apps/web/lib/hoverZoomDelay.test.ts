import { describe, expect, it } from "vitest";
import { ZOOM_OPEN_DELAY_MS, zoomDelayMs } from "./hoverZoomDelay";

const idle = { hovered: true, showing: false, atOnce: false, sinceClosedMs: 10_000 };

describe("zoomDelayMs", () => {
  it("waits before opening a zoom on a newly hovered card", () => {
    expect(zoomDelayMs(idle)).toBe(ZOOM_OPEN_DELAY_MS);
    expect(ZOOM_OPEN_DELAY_MS).toBeGreaterThanOrEqual(500);
    expect(ZOOM_OPEN_DELAY_MS).toBeLessThanOrEqual(1000);
  });

  it("closes at once when the pointer leaves", () => {
    expect(zoomDelayMs({ ...idle, hovered: false, showing: true })).toBe(0);
  });

  it("switches at once from one shown card to the next", () => {
    expect(zoomDelayMs({ ...idle, showing: true })).toBe(0);
    expect(zoomDelayMs({ ...idle, sinceClosedMs: 50 })).toBe(0);
  });

  it("opens at once on keyboard focus", () => {
    expect(zoomDelayMs({ ...idle, atOnce: true })).toBe(0);
  });
});
