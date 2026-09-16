import { getCard, type CardCode } from "@netrunner/data";
import type { Side } from "@netrunner/engine";
import { AGENDA_POINTS_TO_WIN } from "./glossary";

/** How long `ScoreMoment` holds the middle of the table, which the AI's turn waits out. */
export const SCORE_MOMENT_MS = 2400;

/**
 * When each part of `ScoreMoment` happens, in ms from its start. The "+2"
 * glitches in while it decrypts, circuit traces carry it to the Agenda tile,
 * the tile takes the points, and the "+2" glitches out.
 */
export const SCORE_TIMELINE = {
  glitchInMs: 650,
  decryptMs: 800,
  tracesStartMs: 900,
  traceDrawMs: 600,
  landsMs: 1500,
  glitchOutMs: 2100,
  glitchOutLengthMs: 180,
  fadeOutMs: 2200,
} as const;

/** What a scrambling character can show before it settles. */
export const SCRAMBLE_GLYPHS = "01<>/\\#$%&*+=ABCDEF0123456789アイウエオカキクケコサシスセソ";

/**
 * `text` part way through decrypting. Its characters settle in order, the
 * first at `from` and the last at `to` (fractions of the decrypt); the rest
 * still show random glyphs. Spaces never scramble, so the words keep their shape.
 */
export function scrambleText(text: string, progress: number, from: number, to: number, random: () => number = Math.random): string {
  const chars = [...text];
  return chars
    .map((ch, i) => {
      const settlesAt = from + (to - from) * (i / Math.max(1, chars.length - 1));
      return ch === " " || progress >= settlesAt ? ch : SCRAMBLE_GLYPHS[Math.floor(random() * SCRAMBLE_GLYPHS.length)]!;
    })
    .join("");
}

export interface Point {
  x: number;
  y: number;
}

/** A trace: its corners, and how far along it each one is. */
export interface TracePath {
  points: Point[];
  distances: number[];
}

/** The polyline through `corners` with each inner corner cut at 45° by up to `radius`, like a circuit board trace. */
export function chamferPath(corners: readonly Point[], radius: number): TracePath {
  const points: Point[] = corners.length > 0 ? [corners[0]!] : [];
  for (let i = 1; i < corners.length - 1; i++) {
    const [a, b, c] = [corners[i - 1]!, corners[i]!, corners[i + 1]!];
    const inLength = Math.hypot(b.x - a.x, b.y - a.y);
    const outLength = Math.hypot(c.x - b.x, c.y - b.y);
    if (inLength === 0 || outLength === 0) {
      points.push(b);
      continue;
    }
    const cut = Math.min(radius, inLength / 2, outLength / 2);
    points.push(
      { x: b.x - ((b.x - a.x) / inLength) * cut, y: b.y - ((b.y - a.y) / inLength) * cut },
      { x: b.x + ((c.x - b.x) / outLength) * cut, y: b.y + ((c.y - b.y) / outLength) * cut }
    );
  }
  if (corners.length > 1) points.push(corners[corners.length - 1]!);
  const distances = [0];
  for (let i = 1; i < points.length; i++) distances.push(distances[i - 1]! + Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.y - points[i - 1]!.y));
  return { points, distances };
}

export function pathLength(path: TracePath): number {
  return path.distances[path.distances.length - 1] ?? 0;
}

/** The point `distance` along `path`, clamped to its ends. */
export function pointAlong(path: TracePath, distance: number): Point {
  const { points, distances } = path;
  for (let i = 1; i < points.length; i++) {
    if (distance <= distances[i]!) {
      const span = distances[i]! - distances[i - 1]! || 1;
      const u = Math.max(0, (distance - distances[i - 1]!) / span);
      return { x: points[i - 1]!.x + (points[i]!.x - points[i - 1]!.x) * u, y: points[i - 1]!.y + (points[i]!.y - points[i - 1]!.y) * u };
    }
  }
  return points[points.length - 1] ?? { x: 0, y: 0 };
}

export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * `count` traces from the "+2" at `origin` to the Agenda tile at `tile`, side
 * by side in lanes: out of the top or bottom of the text (`clearance` past
 * its middle, whichever faces the tile), across toward the tile, and into
 * the edge of it that faces the text, so they never cross the tiles beside
 * it. Where each one turns is random, so no two scores draw alike.
 */
export function tracePaths(origin: Point, tile: Box, count: number, clearance: number, random: () => number = Math.random): TracePath[] {
  const down = (tile.top + tile.bottom) / 2 > origin.y ? 1 : -1;
  const tileX = (tile.left + tile.right) / 2;
  const endY = down === 1 ? tile.top - 3 : tile.bottom + 3;
  // Lanes into the tile, kept inside its width.
  const endSpread = Math.min(10, (tile.right - tile.left) / (2 * count));
  return Array.from({ length: count }, (_, i) => {
    const lane = i - (count - 1) / 2;
    const startX = origin.x + lane * 28;
    const startY = origin.y + down * clearance;
    const endX = tileX + lane * endSpread;
    const turnY = startY + (endY - startY) * (0.25 + random() * 0.45);
    return chamferPath(
      [
        { x: startX, y: startY },
        { x: startX, y: turnY },
        { x: endX, y: turnY },
        { x: endX, y: endY },
      ],
      18
    );
  });
}

/** The words of a score: "+2", "Agenda points", and a caption naming who scored what. */
export function scoreMomentText(beat: { side: Side; byHuman: boolean; code: CardCode | null; points: number; total: number }): {
  points: string;
  unit: string;
  caption: string;
} {
  const who = beat.byHuman ? "You" : beat.side === "corp" ? "Corp" : "Runner";
  const verb = beat.side === "corp" ? "scored" : "stole";
  const title = beat.code ? getCard(beat.code).title : "an agenda";
  return {
    points: `+${beat.points}`,
    unit: beat.points === 1 ? "Agenda point" : "Agenda points",
    caption: `${who} ${verb} ${title} · ${beat.total}/${AGENDA_POINTS_TO_WIN}`,
  };
}
