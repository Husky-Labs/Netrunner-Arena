/**
 * The zoom into the attacked server as a run starts (#109): the table's two
 * halves grow around the server's column and carry it to where the run
 * tunnel's gate stands, blurring and darkening, while the run scene comes
 * up over them. They stay zoomed for the run and zoom back out after it.
 *
 * The math is here, pure; `useRunZoom` runs it on the page.
 */

export interface Point {
  x: number;
  y: number;
}

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** A zoom in viewport px: `scale` about `origin`, then moved by `shift`. */
export interface RunZoom {
  origin: Point;
  shift: Point;
  scale: number;
}

/** How long the table takes to zoom in or out, in ms. */
export const ZOOM_MS = 1000;
export const ZOOM_EASING = "cubic-bezier(.55,0,.2,1)";
/** How far into the zoom the run scene starts to fade in, and the ice to rise into the tunnel. */
export const SCENE_DELAY_MS = 380;
/** The gap between one gate rising into the tunnel and the next. */
export const GATE_RISE_STAGGER_MS = 110;

const MIN_SCALE = 1.5;
const MAX_SCALE = 3.6;

/**
 * The zoom that carries the server's column (`tile`) to `target`, growing it
 * until it's about half as tall as the table's halves (`halves`), between
 * 1.5 and 3.6 times.
 */
export function runZoomFor(tile: Box, target: Point, halves: Box): RunZoom {
  const origin = { x: tile.left + tile.width / 2, y: tile.top + tile.height / 2 };
  const fit = tile.height > 0 ? (halves.height * 0.55) / tile.height : MAX_SCALE;
  return {
    origin,
    shift: { x: target.x - origin.x, y: target.y - origin.y },
    scale: Math.min(MAX_SCALE, Math.max(MIN_SCALE, fit)),
  };
}

/** Where the gate being faced stands on screen, as the zoom's target: 45% across the table (`RunTunnel`'s GATE_X) and midway down its halves. */
export function zoomTarget(table: Box, halves: Box): Point {
  return { x: table.left + table.width * 0.45, y: halves.top + halves.height / 2 };
}

/** The keyframes that zoom one element whose untransformed box is `el`, and the `transform-origin` that makes every element zoom about the same point. */
export function zoomKeyframes(zoom: RunZoom, el: Box): { transformOrigin: string; keyframes: Keyframe[] } {
  return {
    transformOrigin: `${zoom.origin.x - el.left}px ${zoom.origin.y - el.top}px`,
    keyframes: [
      { transform: "translate(0px, 0px) scale(1)", filter: "blur(0px) brightness(1)" },
      { transform: `translate(${zoom.shift.x}px, ${zoom.shift.y}px) scale(${zoom.scale})`, filter: "blur(6px) brightness(0.3)" },
    ],
  };
}

/** How long a run scene takes to settle as it opens: the scene's delay, then each gate (and the server plate) rising in turn. */
export function sceneEntryMs(iceCount: number, gateMoveMs: number): number {
  return SCENE_DELAY_MS + gateMoveMs + GATE_RISE_STAGGER_MS * iceCount;
}
