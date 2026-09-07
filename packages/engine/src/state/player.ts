import type { InstanceId, ServerId } from "./ids.js";
import type { Server } from "./server.js";

export const BASE_MAX_HAND_SIZE = 5;
export const BASE_MEMORY_UNITS = 4;
export const STARTING_CREDITS = 5;
export const STARTING_HAND_SIZE = 5;
export const CORP_CLICKS_PER_TURN = 3;
export const RUNNER_CLICKS_PER_TURN = 4;

interface PlayerStateCommon {
  credits: number;
  clicks: number;
  tags: number;
  identity: InstanceId;
  agendaPoints: number;
  /** Modifier applied on top of BASE_MAX_HAND_SIZE by cards (e.g. Superconducting Hub). */
  handSizeModifier: number;
}

export interface CorpState extends PlayerStateCommon {
  side: "corp";
  badPublicity: number;
  hq: InstanceId[];
  /** Ordered, index 0 = top of R&D (spec §5.1). */
  rd: InstanceId[];
  archivesFaceUp: InstanceId[];
  archivesFaceDown: InstanceId[];
  scoreArea: InstanceId[];
  servers: Record<ServerId, Server>;
  nextRemoteSeq: number;
  setAside: InstanceId[];
  /** Reset to 0 at the start of every Corp turn — Neurospike's "X = sum of printed agenda points on agendas you scored this turn". */
  agendaPointsScoredThisTurn: number;
  /** Set for the remainder of the turn by cards like Luminal Transubstantiation ("you cannot score agendas for the remainder of the turn"); reset at the start of every Corp turn. */
  cannotScoreThisTurn: boolean;
}

export interface RunnerState extends PlayerStateCommon {
  side: "runner";
  /** Core/brain damage counters — each permanently reduces max hand size (CR §5.5.3b). */
  coreDamage: number;
  memoryUnits: { available: number; used: number };
  link: number;
  stack: InstanceId[];
  grip: InstanceId[];
  heap: InstanceId[];
  scoreArea: InstanceId[];
  rig: { programs: InstanceId[]; hardware: InstanceId[]; resources: InstanceId[] };
  setAside: InstanceId[];
  /** Reset to false at the start of every Runner turn — several cards key off "if you made a successful run this turn" (Carmen, Marjanah). */
  madeSuccessfulRunThisTurn: boolean;
  /** Snapshot of `madeSuccessfulRunThisTurn` taken right before it resets, at the start of every Runner turn — Public Trail: "play only if the Runner made a successful run during their last turn". */
  madeSuccessfulRunLastTurn: boolean;
  /** Every server a run was initiated against this turn (regardless of outcome) — reset at the start of every Runner turn. Red Team: "a central server you have not run this turn". */
  ranServersThisTurn: ServerId[];
}

export function maxHandSize(player: CorpState | RunnerState): number {
  const base = BASE_MAX_HAND_SIZE + player.handSizeModifier;
  if (player.side === "runner") return base - player.coreDamage;
  return base;
}
