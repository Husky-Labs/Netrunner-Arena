import { describe, expect, it } from "vitest";
import { runZoomFor, sceneEntryMs, zoomKeyframes, zoomTarget } from "./runZoom";

const halves = { left: 0, top: 100, width: 1400, height: 600 };

describe("runZoomFor", () => {
  it("carries the server's center to the target, grown to about half the halves' height", () => {
    const tile = { left: 900, top: 150, width: 100, height: 110 };
    const zoom = runZoomFor(tile, { x: 630, y: 400 }, halves);
    expect(zoom.origin).toEqual({ x: 950, y: 205 });
    expect(zoom.shift).toEqual({ x: -320, y: 195 });
    expect(zoom.scale).toBeCloseTo(3);
  });

  it("keeps the zoom between 1.5 and 3.6 times", () => {
    expect(runZoomFor({ left: 0, top: 0, width: 10, height: 20 }, { x: 0, y: 0 }, halves).scale).toBe(3.6);
    expect(runZoomFor({ left: 0, top: 0, width: 300, height: 500 }, { x: 0, y: 0 }, halves).scale).toBe(1.5);
  });
});

describe("zoomKeyframes", () => {
  it("zooms each element about the same screen point, whatever its own position", () => {
    const zoom = runZoomFor({ left: 900, top: 150, width: 100, height: 110 }, { x: 630, y: 400 }, halves);
    expect(zoomKeyframes(zoom, { left: 0, top: 100, width: 1400, height: 290 }).transformOrigin).toBe("950px 105px");
    expect(zoomKeyframes(zoom, { left: 0, top: 410, width: 1400, height: 290 }).transformOrigin).toBe("950px -205px");
  });
});

describe("zoomTarget", () => {
  it("is where the gate being faced stands: 45% across, midway down the halves", () => {
    expect(zoomTarget({ left: 0, top: 0, width: 1000, height: 900 }, halves)).toEqual({ x: 450, y: 400 });
  });
});

describe("sceneEntryMs", () => {
  it("waits for every gate and the server plate to rise", () => {
    expect(sceneEntryMs(0, 1000)).toBe(1380);
    expect(sceneEntryMs(3, 1000)).toBe(1710);
  });
});
