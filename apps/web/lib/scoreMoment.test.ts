import type { CardCode } from "@netrunner/data";
import { describe, expect, it } from "vitest";
import {
  chamferPath,
  pathLength,
  pointAlong,
  SCORE_MOMENT_MS,
  SCORE_TIMELINE,
  SCRAMBLE_GLYPHS,
  scoreMomentText,
  scrambleText,
  tracePaths,
} from "./scoreMoment";

describe("scrambleText", () => {
  const glyph = () => 0; // always the first glyph

  it("scrambles every character but spaces before any settle", () => {
    expect(scrambleText("AB CD", 0, 0.2, 1, glyph)).toBe(`${SCRAMBLE_GLYPHS[0]}${SCRAMBLE_GLYPHS[0]} ${SCRAMBLE_GLYPHS[0]}${SCRAMBLE_GLYPHS[0]}`);
  });

  it("settles the characters in order between from and to", () => {
    // Four characters settle at 0.2, 0.4, 0.6 and 0.8.
    expect(scrambleText("ABCD", 0.5, 0.2, 0.8, glyph)).toBe(`AB${SCRAMBLE_GLYPHS[0]}${SCRAMBLE_GLYPHS[0]}`);
    expect(scrambleText("ABCD", 0.8, 0.2, 0.8, glyph)).toBe("ABCD");
  });
});

describe("trace paths", () => {
  it("cuts each inner corner at 45°, no more than half of either side", () => {
    const path = chamferPath(
      [
        { x: 0, y: 0 },
        { x: 0, y: 100 },
        { x: 10, y: 100 },
      ],
      18
    );
    expect(path.points).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: 95 },
      { x: 5, y: 100 },
      { x: 10, y: 100 },
    ]);
    expect(pathLength(path)).toBeCloseTo(95 + Math.hypot(5, 5) + 5);
  });

  it("finds the point a distance along, clamped to the ends", () => {
    const path = chamferPath(
      [
        { x: 0, y: 0 },
        { x: 0, y: 50 },
      ],
      18
    );
    expect(pointAlong(path, 20)).toEqual({ x: 0, y: 20 });
    expect(pointAlong(path, 500)).toEqual({ x: 0, y: 50 });
    expect(pointAlong(path, -5)).toEqual({ x: 0, y: 0 });
  });

  it("run from past the text toward the tile and into its near edge, within its width", () => {
    const origin = { x: 600, y: 400 };
    const below = { left: 20, right: 120, top: 700, bottom: 760 };
    const paths = tracePaths(origin, below, 3, 90, () => 0.5);
    expect(paths).toHaveLength(3);
    for (const path of paths) {
      expect(path.points[0]!.y).toBe(490);
      const end = path.points[path.points.length - 1]!;
      expect(end.y).toBe(697);
      expect(end.x).toBeGreaterThan(below.left);
      expect(end.x).toBeLessThan(below.right);
    }
    // The opponent's tile, above: out of the top of the text, into the tile's bottom edge.
    const above = tracePaths(origin, { left: 20, right: 120, top: 10, bottom: 70 }, 2, 90, () => 0.5);
    expect(above[0]!.points[0]!.y).toBe(310);
    expect(above[0]!.points[above[0]!.points.length - 1]!.y).toBe(73);
  });
});

describe("scoreMomentText", () => {
  const officeCode = "30067" as CardCode; // Offworld Office

  it("names who scored or stole what, and their new total", () => {
    expect(scoreMomentText({ side: "corp", byHuman: false, code: officeCode, points: 2, total: 5 })).toEqual({
      points: "+2",
      unit: "Agenda points",
      caption: "Corp scored Offworld Office · 5/7",
    });
    expect(scoreMomentText({ side: "runner", byHuman: true, code: officeCode, points: 1, total: 1 })).toEqual({
      points: "+1",
      unit: "Agenda point",
      caption: "You stole Offworld Office · 1/7",
    });
  });
});

describe("SCORE_TIMELINE", () => {
  it("lands the points once the traces reach the tile, and fades out before the moment ends", () => {
    const t = SCORE_TIMELINE;
    expect(t.landsMs).toBe(t.tracesStartMs + t.traceDrawMs);
    expect(t.decryptMs).toBeLessThan(t.tracesStartMs);
    expect(t.glitchOutMs + t.glitchOutLengthMs).toBeLessThanOrEqual(SCORE_MOMENT_MS);
    expect(t.fadeOutMs).toBeLessThan(SCORE_MOMENT_MS);
  });
});
