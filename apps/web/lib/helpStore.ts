import { create } from "zustand";
import { loadDismissedHints, loadShowHints, saveDismissedHints, saveShowHints } from "./preferences";

/**
 * Whether "How to play" is open, and the first-game hints' switch and the
 * hints already dismissed, kept apart from the game store since none of it
 * touches the game. The switch and the dismissed hints are remembered in this
 * browser (lib/preferences.ts).
 */
interface HelpStore {
  howToPlayOpen: boolean;
  showHints: boolean;
  dismissedHints: readonly string[];
  openHowToPlay(): void;
  closeHowToPlay(): void;
  /** "Got it": this hint doesn't come back. */
  dismissHint(id: string): void;
  /** Turning hints back on starts them over, so the dismissed ones show again. */
  setShowHints(show: boolean): void;
}

export const useHelpStore = create<HelpStore>((set, get) => ({
  howToPlayOpen: false,
  showHints: loadShowHints(),
  dismissedHints: loadDismissedHints(),
  openHowToPlay() {
    set({ howToPlayOpen: true });
  },
  closeHowToPlay() {
    set({ howToPlayOpen: false });
  },
  dismissHint(id) {
    if (get().dismissedHints.includes(id)) return;
    const dismissedHints = [...get().dismissedHints, id];
    saveDismissedHints(dismissedHints);
    set({ dismissedHints });
  },
  setShowHints(show) {
    saveShowHints(show);
    if (show) saveDismissedHints([]);
    set(show ? { showHints: true, dismissedHints: [] } : { showHints: false });
  },
}));
