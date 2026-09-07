import type { InstanceId, ServerId } from "./ids.js";

/**
 * Placeholder shape for the CR §11.4 run state machine, sufficient to type
 * GameState.run (null when no run is active) ahead of the M4 run/breach/
 * access implementation. Expanded, not replaced, when that lands.
 */
export interface RunState {
  attackedServer: ServerId;
  phase: "initiation" | "approach-ice" | "encounter-ice" | "movement" | "success" | "run-ends";
  /** Index into the attacked server's `ice` array (outermost-first traversal order). */
  approachIndex: number;
  successful: boolean;
  brokenSubroutines: Record<InstanceId, readonly number[]>;
  accessCountModifier: number;
  rezCostModifier: number;
  runCredits: number;
}
