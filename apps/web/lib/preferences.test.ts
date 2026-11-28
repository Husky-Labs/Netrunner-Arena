import { describe, expect, it } from "vitest";
import {
  loadAiSpeed,
  loadDismissedHints,
  loadShowCardKey,
  loadShowHints,
  loadShowTurnRecap,
  saveAiSpeed,
  saveDismissedHints,
  saveShowCardKey,
  saveShowHints,
  saveShowTurnRecap,
  type PreferenceStorage,
} from "./preferences";

function memoryStorage(): PreferenceStorage {
  const values = new Map<string, string>();
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => void values.set(key, value) };
}

const blocked: PreferenceStorage = {
  getItem: () => {
    throw new Error("blocked");
  },
  setItem: () => {
    throw new Error("blocked");
  },
};

describe("show card key preference", () => {
  it("is on until it's turned off", () => {
    expect(loadShowCardKey(memoryStorage())).toBe(true);
    expect(loadShowCardKey(null)).toBe(true);
  });

  it("remembers what it was set to", () => {
    const storage = memoryStorage();
    saveShowCardKey(false, storage);
    expect(loadShowCardKey(storage)).toBe(false);
    saveShowCardKey(true, storage);
    expect(loadShowCardKey(storage)).toBe(true);
  });

  it("falls back to on, without throwing, when storage is blocked", () => {
    expect(() => saveShowCardKey(false, blocked)).not.toThrow();
    expect(loadShowCardKey(blocked)).toBe(true);
  });
});

describe("turn recap preference", () => {
  it("is on until it's turned off, and remembers what it was set to", () => {
    const storage = memoryStorage();
    expect(loadShowTurnRecap(storage)).toBe(true);
    saveShowTurnRecap(false, storage);
    expect(loadShowTurnRecap(storage)).toBe(false);
    expect(loadShowCardKey(storage)).toBe(true);
    saveShowTurnRecap(true, storage);
    expect(loadShowTurnRecap(storage)).toBe(true);
  });

  it("falls back to on, without throwing, when storage is blocked", () => {
    expect(() => saveShowTurnRecap(false, blocked)).not.toThrow();
    expect(loadShowTurnRecap(blocked)).toBe(true);
  });
});

describe("AI speed preference", () => {
  it("is normal until another speed is picked", () => {
    expect(loadAiSpeed(memoryStorage())).toBe("normal");
    expect(loadAiSpeed(null)).toBe("normal");
  });

  it("remembers the speed picked", () => {
    const storage = memoryStorage();
    saveAiSpeed("slow", storage);
    expect(loadAiSpeed(storage)).toBe("slow");
    saveAiSpeed("fast", storage);
    expect(loadAiSpeed(storage)).toBe("fast");
  });

  it("ignores a value it doesn't know, and storage that's blocked", () => {
    const storage = memoryStorage();
    storage.setItem("netrunner:aiSpeed", "ludicrous");
    expect(loadAiSpeed(storage)).toBe("normal");
    expect(() => saveAiSpeed("slow", blocked)).not.toThrow();
    expect(loadAiSpeed(blocked)).toBe("normal");
  });
});

describe("first-game hint preferences", () => {
  it("show hints until they're turned off", () => {
    const storage = memoryStorage();
    expect(loadShowHints(storage)).toBe(true);
    saveShowHints(false, storage);
    expect(loadShowHints(storage)).toBe(false);
  });

  it("remember which hints were dismissed, and ignore anything unreadable", () => {
    const storage = memoryStorage();
    expect(loadDismissedHints(storage)).toEqual([]);
    saveDismissedHints(["runner-turn", "mulligan"], storage);
    expect(loadDismissedHints(storage)).toEqual(["runner-turn", "mulligan"]);
    storage.setItem("netrunner:dismissedHints", "{not json");
    expect(loadDismissedHints(storage)).toEqual([]);
    storage.setItem("netrunner:dismissedHints", JSON.stringify(["ok", 3]));
    expect(loadDismissedHints(storage)).toEqual(["ok"]);
  });

  it("fall back to defaults, without throwing, when storage is blocked", () => {
    expect(() => saveDismissedHints(["x"], blocked)).not.toThrow();
    expect(loadDismissedHints(blocked)).toEqual([]);
    expect(loadShowHints(blocked)).toBe(true);
  });
});
