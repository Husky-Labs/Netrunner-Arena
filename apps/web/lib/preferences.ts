import { AI_SPEEDS, type AiSpeed } from "./aiPacing";

/**
 * Settings a player sets once and keeps across games, in this browser's
 * `localStorage`. Storage can be missing (prerendering) or throw (a private
 * window, blocked site data); then the default applies and nothing is saved.
 */

export interface PreferenceStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const SHOW_CARD_KEY = "netrunner:showCardKey";

/** This browser's `localStorage`, or null where there isn't one to use. */
export function browserStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** A switch that's on unless it was turned off. */
function loadOnByDefault(key: string, storage: PreferenceStorage | null): boolean {
  try {
    return storage?.getItem(key) !== "false";
  } catch {
    return true;
  }
}

function saveSwitch(key: string, on: boolean, storage: PreferenceStorage | null): void {
  try {
    storage?.setItem(key, String(on));
  } catch {
    // Not saved: it lasts until the page reloads.
  }
}

/** Whether the card key shows beside a zoomed card. On unless it was turned off. */
export function loadShowCardKey(storage: PreferenceStorage | null = browserStorage()): boolean {
  return loadOnByDefault(SHOW_CARD_KEY, storage);
}

export function saveShowCardKey(show: boolean, storage: PreferenceStorage | null = browserStorage()): void {
  saveSwitch(SHOW_CARD_KEY, show, storage);
}

const SHOW_TURN_RECAP_KEY = "netrunner:showTurnRecap";

/** Whether the recap of the AI's turn comes up as it ends (`TurnRecap`). On unless it was turned off. */
export function loadShowTurnRecap(storage: PreferenceStorage | null = browserStorage()): boolean {
  return loadOnByDefault(SHOW_TURN_RECAP_KEY, storage);
}

export function saveShowTurnRecap(show: boolean, storage: PreferenceStorage | null = browserStorage()): void {
  saveSwitch(SHOW_TURN_RECAP_KEY, show, storage);
}

const AI_SPEED_KEY = "netrunner:aiSpeed";

/** How fast the AI's moves play out (`lib/aiPacing.ts`). Normal unless another speed was picked. */
export function loadAiSpeed(storage: PreferenceStorage | null = browserStorage()): AiSpeed {
  try {
    const saved = storage?.getItem(AI_SPEED_KEY);
    return AI_SPEEDS.find((speed) => speed === saved) ?? "normal";
  } catch {
    return "normal";
  }
}

export function saveAiSpeed(speed: AiSpeed, storage: PreferenceStorage | null = browserStorage()): void {
  try {
    storage?.setItem(AI_SPEED_KEY, speed);
  } catch {
    // Not saved: it lasts until the page reloads.
  }
}

const SHOW_HINTS_KEY = "netrunner:showHints";

/** Whether first-game hints come up during play (`FirstGameHint`). On unless they were turned off. */
export function loadShowHints(storage: PreferenceStorage | null = browserStorage()): boolean {
  return loadOnByDefault(SHOW_HINTS_KEY, storage);
}

export function saveShowHints(show: boolean, storage: PreferenceStorage | null = browserStorage()): void {
  saveSwitch(SHOW_HINTS_KEY, show, storage);
}

const DISMISSED_HINTS_KEY = "netrunner:dismissedHints";

/** The first-game hints already dismissed with "Got it" (`lib/firstGame.ts`'s ids). None unless some were. */
export function loadDismissedHints(storage: PreferenceStorage | null = browserStorage()): string[] {
  try {
    const parsed: unknown = JSON.parse(storage?.getItem(DISMISSED_HINTS_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export function saveDismissedHints(ids: readonly string[], storage: PreferenceStorage | null = browserStorage()): void {
  try {
    storage?.setItem(DISMISSED_HINTS_KEY, JSON.stringify(ids));
  } catch {
    // Not saved: it lasts until the page reloads.
  }
}
