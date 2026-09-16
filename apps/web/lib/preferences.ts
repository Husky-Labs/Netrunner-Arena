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

/** Whether the card key shows beside a zoomed card. On unless it was turned off. */
export function loadShowCardKey(storage: PreferenceStorage | null = browserStorage()): boolean {
  try {
    return storage?.getItem(SHOW_CARD_KEY) !== "false";
  } catch {
    return true;
  }
}

export function saveShowCardKey(show: boolean, storage: PreferenceStorage | null = browserStorage()): void {
  try {
    storage?.setItem(SHOW_CARD_KEY, String(show));
  } catch {
    // Not saved: it lasts until the page reloads.
  }
}
