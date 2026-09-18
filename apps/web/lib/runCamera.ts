import type { InstanceId, RunState } from "@netrunner/engine";
import { CARD_ASPECT, type Size } from "./tableLayout";

/**
 * The run scene's camera (`RunTunnel`). The attacked server's ice stands as a
 * row of gates in the order a run meets it, outermost first, with the server
 * itself one step past the innermost ice. The camera sits somewhere along
 * that row: on a gate while approaching or encountering it, halfway past it
 * during Movement, and at the server once no ice is left.
 */

/** The attacked server's ice in the order a run meets it, outermost first. `Server.ice` is innermost-first (spec §5.1). */
export function approachOrder(ice: readonly InstanceId[]): InstanceId[] {
  return [...ice].reverse();
}

/**
 * Where the camera is: 0 at the outermost ice, `iceCount` at the server.
 * During Movement the engine's `approachIndex` still points at the ice just
 * passed (it moves inward when Movement continues), so the camera is halfway
 * between that ice and whatever is next.
 */
export function cameraPosition(run: Pick<RunState, "phase" | "approachIndex">, iceCount: number): number {
  if (run.approachIndex < 0) return iceCount;
  const gate = iceCount - 1 - run.approachIndex;
  return run.phase === "movement" ? gate + 0.5 : gate;
}

/**
 * Where the run scene's camera stands in a game, as a key that changes
 * exactly when the camera moves: the server under attack and the camera's
 * position there. Null with no run on.
 */
export function cameraStop(state: {
  run: Pick<RunState, "phase" | "approachIndex" | "attackedServer"> | null;
  corp: { servers: Partial<Record<string, { ice: readonly unknown[] }>> };
}): string | null {
  const run = state.run;
  if (!run) return null;
  return `${run.attackedServer}@${cameraPosition(run, state.corp.servers[run.attackedServer]?.ice.length ?? 0)}`;
}

export type TrackState = "passed" | "current" | "ahead";

/** A stop on the run's progress track (a gate by its approach-order index, or the server at `iceCount`) relative to the camera. */
export function trackState(index: number, position: number): TrackState {
  if (index === position) return "current";
  return index < position ? "passed" : "ahead";
}

export interface GatePose {
  /** Sideways, as a percentage of the gate's own width. */
  x: number;
  /** Up (negative) or down, as a percentage of the gate's own height. */
  y: number;
  /** Toward the viewer (positive) or away, in px. */
  z: number;
  /** Tilt back as a gate falls away behind the camera, in degrees. */
  rotateX: number;
  /** On top of the shrink that distance gives it. */
  scale: number;
  opacity: number;
  brightness: number;
}

/** How far back each gate further ahead stands. The scene's perspective is 1100px. */
const GATE_DEPTH = 900;

/** How long the camera takes to move from one place to the next, in ms. The AI's next step during a run waits for it (`lib/store.ts`). */
export const GATE_MOVE_MS = 1000;

/**
 * A gate's place in the tunnel, from how far ahead of the camera it is.
 * The gate being faced stands flat and full size. Each one further ahead is
 * pushed back, smaller and dimmer, and far enough up and to the right that it
 * clears the gate in front of it, so the whole way to the server shows. A gate the
 * camera has passed drops away below and toward the viewer, gone by the
 * time the camera is halfway to the next.
 */
export function gatePose(offset: number): GatePose {
  if (offset < 0) {
    const t = Math.min(1, -offset * 2);
    return { x: 0, y: t * 140, z: t * 400, rotateX: -t * 28, scale: 1, opacity: 1 - t, brightness: 1 };
  }
  return {
    x: offset * 110,
    y: -offset * 50,
    z: -offset * GATE_DEPTH,
    rotateX: 0,
    scale: Math.max(0.7, 1 - offset * 0.1),
    opacity: Math.max(0.35, 1 - offset * 0.2),
    brightness: Math.max(0.5, 1 - offset * 0.15),
  };
}

export function gateTransform(pose: GatePose): string {
  return `translate3d(${pose.x}%, ${pose.y}%, ${pose.z}px) rotateX(${pose.rotateX}deg) scale(${pose.scale})`;
}

const GATE_MIN = 96;
const GATE_MAX = 300;

/** The width of the gate being faced: as tall as most of the tunnel's height allows, and never more than a third of its width, so the ice ahead has room to show. */
export function gateCardWidth(tunnel: Size): number {
  const fit = Math.min((tunnel.height * 0.62) / CARD_ASPECT, tunnel.width * 0.32);
  return Math.round(Math.min(GATE_MAX, Math.max(GATE_MIN, fit)));
}
