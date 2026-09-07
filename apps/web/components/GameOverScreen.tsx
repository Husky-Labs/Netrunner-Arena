"use client";

import type { GameState } from "@netrunner/engine";
import { useGameStore } from "../lib/store";

/**
 * Game over screen (spec §10.4): win condition, a copyable seed + action
 * log for bug reports, and a way back to a fresh game. "Rematch with same
 * decks" and the full action-log-as-JSON export are deferred — see
 * docs/UI_STATUS.md; the seed alone is enough to reproduce the opening
 * position given the same deck-building logic (lib/deck.ts), just not a
 * mid-game replay yet.
 */
export function GameOverScreen({ state, seedNote }: { state: GameState; seedNote: string }) {
  const goHome = useGameStore((s) => s.goHome);
  const winner = state.winner;

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center gap-4 p-8 text-center">
      <h1 className="text-2xl font-bold text-accent">
        {winner === "draw" ? "Game drawn" : `${winner === "corp" ? "Corp" : "Runner"} wins`}
      </h1>
      <p className="text-sm text-[#9aa3b8]">
        Corp {state.corp.agendaPoints}/7 agenda points — Runner {state.runner.agendaPoints}/7 agenda points, turn{" "}
        {state.turn.turnNumber}.
      </p>
      <code className="rounded border border-line bg-panel px-3 py-2 text-xs text-[#c3c9d6]">{seedNote}</code>
      <button type="button" className="focus-ring rounded bg-accent px-4 py-3 font-semibold text-ink hover:brightness-110" onClick={goHome}>
        New game
      </button>
    </main>
  );
}
