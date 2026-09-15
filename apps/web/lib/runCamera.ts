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
  opacity: number;
  brightness: number;
}

/** How far back each gate further ahead stands. The scene's perspective is 1100px. */
const GATE_DEPTH = 900;

/**
 * A gate's place in the tunnel, from how far ahead of the camera it is.
 * The gate being faced stands flat and full size. Each one further ahead is
 * pushed back, up and a little to the right, so the ice ahead peeks out from
 * behind it, and dimmer, down to the server at the far end. A gate the
 * camera has passed drops away below and toward the viewer, gone by the
 * time the camera is halfway to the next.
 */
export function gatePose(offset: number): GatePose {
  if (offset < 0) {
    const t = Math.min(1, -offset * 2);
    return { x: 0, y: t * 140, z: t * 400, rotateX: -t * 28, opacity: 1 - t, brightness: 1 };
  }
  return {
    x: offset * 45,
    y: -offset * 18,
    z: -offset * GATE_DEPTH,
    rotateX: 0,
    opacity: Math.max(0.15, 1 - offset * 0.3),
    brightness: Math.max(0.35, 1 - offset * 0.22),
  };
}

export function gateTransform(pose: GatePose): string {
  return `translate3d(${pose.x}%, ${pose.y}%, ${pose.z}px) rotateX(${pose.rotateX}deg)`;
}

const GATE_MIN = 96;
const GATE_MAX = 300;

/** The width of the gate being faced: as tall as most of the tunnel's height allows, and never more than a third of its width, so the ice ahead has room to show. */
export function gateCardWidth(tunnel: Size): number {
  const fit = Math.min((tunnel.height * 0.62) / CARD_ASPECT, tunnel.width * 0.32);
  return Math.round(Math.min(GATE_MAX, Math.max(GATE_MIN, fit)));
}
