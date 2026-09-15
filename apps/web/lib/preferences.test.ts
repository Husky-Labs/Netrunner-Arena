import { describe, expect, it } from "vitest";
import { loadShowCardKey, saveShowCardKey, type PreferenceStorage } from "./preferences";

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
