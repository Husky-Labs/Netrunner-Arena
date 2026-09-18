import { seedRng } from "@netrunner/engine";
import { describe, expect, it } from "vitest";
import { CORP_IDENTITIES } from "./deck";
import {
  clearSavedGame,
  DEFAULT_SETUP,
  loadGameSetup,
  loadSavedGame,
  SAVE_VERSION,
  saveGame,
  saveGameSetup,
  type SavedGame,
  type SaveStorage,
} from "./savedGame";

function memoryStorage(): SaveStorage & { values: Map<string, string> } {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: (key) => void values.delete(key),
  };
}

const blocked: SaveStorage = {
  getItem: () => {
    throw new Error("blocked");
  },
  setItem: () => {
    throw new Error("blocked");
  },
  removeItem: () => {
    throw new Error("blocked");
  },
};

const game: SavedGame = {
  version: SAVE_VERSION,
  humanSide: "runner",
  difficulty: "hard",
  seed: 4004,
  identities: DEFAULT_SETUP.identities,
  turnNumber: 4,
  state: "{}",
  botRngs: { corp: seedRng(1), runner: seedRng(2) },
  log: [],
  elapsedMs: 1000,
  warnedLethalThisGame: false,
  turnStartSnapshot: null,
  turnStartBotRngs: { corp: seedRng(1), runner: seedRng(2) },
  logLengthAtSnapshot: 0,
};

describe("saved game", () => {
  it("is kept until it's cleared", () => {
    const storage = memoryStorage();
    expect(loadSavedGame(storage)).toBeNull();
    saveGame(game, storage);
    expect(loadSavedGame(storage)).toEqual(game);
    clearSavedGame(storage);
    expect(loadSavedGame(storage)).toBeNull();
  });

  it("ignores a save from another version or one that isn't JSON", () => {
    const storage = memoryStorage();
    saveGame({ ...game, version: 99 as typeof SAVE_VERSION }, storage);
    expect(loadSavedGame(storage)).toBeNull();
    storage.values.set([...storage.values.keys()][0]!, "not json");
    expect(loadSavedGame(storage)).toBeNull();
  });

  it("drops the old save when a new one doesn't fit", () => {
    const storage = memoryStorage();
    saveGame(game, storage);
    const full: SaveStorage = {
      ...storage,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    saveGame({ ...game, turnNumber: 5 }, full);
    expect(loadSavedGame(storage)).toBeNull();
  });

  it("does nothing, without throwing, when storage is blocked or missing", () => {
    expect(() => saveGame(game, blocked)).not.toThrow();
    expect(loadSavedGame(blocked)).toBeNull();
    expect(loadSavedGame(null)).toBeNull();
  });
});

describe("game setup", () => {
  it("remembers the last side, difficulty and identities", () => {
    const storage = memoryStorage();
    expect(loadGameSetup(storage)).toEqual(DEFAULT_SETUP);
    const setup = { side: "corp" as const, difficulty: "easy" as const, identities: { ...DEFAULT_SETUP.identities, corp: CORP_IDENTITIES.at(-1)! } };
    saveGameSetup(setup, storage);
    expect(loadGameSetup(storage)).toEqual(setup);
  });

  it("falls back to the defaults for anything it doesn't recognise", () => {
    const storage = memoryStorage();
    storage.setItem("netrunner:gameSetup", JSON.stringify({ side: "spectator", difficulty: "hard", identities: { corp: "99999" } }));
    expect(loadGameSetup(storage)).toEqual({ ...DEFAULT_SETUP, difficulty: "hard" });
    expect(loadGameSetup(blocked)).toEqual(DEFAULT_SETUP);
  });
});
