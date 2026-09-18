import type { Difficulty } from "@netrunner/ai";
import type { RngState, Side } from "@netrunner/engine";
import { CORP_IDENTITIES, DEFAULT_IDENTITIES, RUNNER_IDENTITIES, type IdentityChoice } from "./deck";
import { browserStorage } from "./preferences";
import type { LogEntry } from "./storeTypes";

/**
 * The game in progress, kept in this browser's `localStorage` so a reload or a
 * closed tab doesn't lose it, and the home screen's last choices. Like
 * lib/preferences.ts, storage can be missing or throw; then nothing is kept.
 */

export interface SaveStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface BotRngs {
  corp: RngState;
  runner: RngState;
}

/** What the home screen starts a game with. */
export interface GameSetupChoice {
  side: Side;
  difficulty: Difficulty;
  identities: IdentityChoice;
}

/**
 * A game at a point where the human has just acted (or the game or a rewind
 * has just begun), with the bots' RNGs at that point. The AI's reply isn't
 * saved: the bots are deterministic, so resuming computes the same reply
 * again and plays it out.
 */
export interface SavedGame {
  version: typeof SAVE_VERSION;
  humanSide: Side;
  difficulty: Difficulty;
  seed: number;
  identities: IdentityChoice;
  /** The game's turn, for telling saves apart on the home screen. */
  turnNumber: number;
  /** `serialize(gameState)`. */
  state: string;
  botRngs: BotRngs;
  log: LogEntry[];
  /** How long the game had been going, for the log's times. */
  elapsedMs: number;
  warnedLethalThisGame: boolean;
  turnStartSnapshot: string | null;
  turnStartBotRngs: BotRngs;
  logLengthAtSnapshot: number;
}

export const SAVE_VERSION = 1;
const SAVED_GAME_KEY = "netrunner:savedGame";
const SETUP_KEY = "netrunner:gameSetup";

/** Keeps `game`, replacing any earlier save. A save too big for storage is dropped rather than left stale. */
export function saveGame(game: SavedGame, storage: SaveStorage | null = browserStorage()): void {
  try {
    storage?.setItem(SAVED_GAME_KEY, JSON.stringify(game));
  } catch {
    clearSavedGame(storage);
  }
}

/** The saved game, or null when there isn't one this build can read. The engine checks the state's own version when it's deserialized. */
export function loadSavedGame(storage: SaveStorage | null = browserStorage()): SavedGame | null {
  try {
    const raw = storage?.getItem(SAVED_GAME_KEY);
    if (!raw) return null;
    const game = JSON.parse(raw) as SavedGame;
    return game?.version === SAVE_VERSION && typeof game.state === "string" ? game : null;
  } catch {
    return null;
  }
}

export function clearSavedGame(storage: SaveStorage | null = browserStorage()): void {
  try {
    storage?.removeItem(SAVED_GAME_KEY);
  } catch {
    // Nothing to do: it couldn't be read back either.
  }
}

export const DEFAULT_SETUP: GameSetupChoice = { side: "runner", difficulty: "normal", identities: DEFAULT_IDENTITIES };

/** The side, difficulty and identities the last game started with, or the defaults. */
export function loadGameSetup(storage: SaveStorage | null = browserStorage()): GameSetupChoice {
  try {
    const raw = storage?.getItem(SETUP_KEY);
    if (!raw) return DEFAULT_SETUP;
    const setup = JSON.parse(raw) as Partial<GameSetupChoice>;
    return {
      side: setup.side === "corp" || setup.side === "runner" ? setup.side : DEFAULT_SETUP.side,
      difficulty: setup.difficulty === "easy" || setup.difficulty === "normal" || setup.difficulty === "hard" ? setup.difficulty : DEFAULT_SETUP.difficulty,
      identities: {
        corp: CORP_IDENTITIES.includes(setup.identities?.corp as never) ? setup.identities!.corp : DEFAULT_SETUP.identities.corp,
        runner: RUNNER_IDENTITIES.includes(setup.identities?.runner as never) ? setup.identities!.runner : DEFAULT_SETUP.identities.runner,
      },
    };
  } catch {
    return DEFAULT_SETUP;
  }
}

export function saveGameSetup(setup: GameSetupChoice, storage: SaveStorage | null = browserStorage()): void {
  try {
    storage?.setItem(SETUP_KEY, JSON.stringify(setup));
  } catch {
    // Not kept: the home screen falls back to the defaults.
  }
}
