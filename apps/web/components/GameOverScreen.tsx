"use client";

import type { GameState } from "@netrunner/engine";
import { useGameStore, type LogEntry } from "../lib/store";

/** How the game was won, in a sentence. */
export function winReason(state: GameState, log: readonly LogEntry[]): string {
  if (state.winner === "corp") {
    if (log.some((entry) => entry.event.kind === "flatlined") || state.corp.agendaPoints < 7) {
      return "The Runner was flatlined: more damage than cards in their grip.";
    }
    return "The Corp scored 7 agenda points.";
  }
  if (state.winner === "runner") {
    if (state.runner.agendaPoints >= 7) return "The Runner stole 7 agenda points.";
    return "The Corp had to draw from an empty R&D.";
  }
  return "Neither side won.";
}

/**
 * Game over (spec §10.4), shown over the final table rather than instead of
 * it: how the game was won, the final score, a copyable seed for bug
 * reports, and the ways on — play the same game again, look over the table
 * and the history first, or go back to pick a new game. `page.tsx` holds it
 * back until the last run's outcome has played, so a winning steal is seen
 * before the result. The full action-log-as-JSON export is still deferred —
 * see docs/UI_STATUS.md.
 */
export function GameOverScreen({
  state,
  log,
  seedNote,
  onReview,
}: {
  state: GameState;
  log: readonly LogEntry[];
  seedNote: string;
  onReview: () => void;
}) {
  const goHome = useGameStore((s) => s.goHome);
  const rematch = useGameStore((s) => s.rematch);
  const winner = state.winner;

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4">
      <div
        role="dialog"
        aria-labelledby="game-over-title"
        className="flex max-w-lg flex-col items-center gap-4 rounded-xl border border-accent/60 bg-panel p-6 text-center shadow-[0_20px_60px_rgba(0,0,0,0.8)]"
      >
        <h1 id="game-over-title" className="text-2xl font-bold text-accent">
          {winner === "draw" ? "Game drawn" : `${winner === "corp" ? "Corp" : "Runner"} wins`}
        </h1>
        <p className="text-sm text-[#e7e9ee]">{winReason(state, log)}</p>
        <p className="text-sm text-[#9aa3b8]">
          Corp {state.corp.agendaPoints}/7 agenda points — Runner {state.runner.agendaPoints}/7 agenda points, turn{" "}
          {state.turn.turnNumber}.
        </p>
        <code className="rounded border border-line bg-ink px-3 py-2 text-xs text-[#c3c9d6]">{seedNote}</code>
        <div className="flex flex-wrap justify-center gap-2">
          <button type="button" className="focus-ring rounded bg-accent px-4 py-3 font-semibold text-ink hover:brightness-110" onClick={rematch}>
            Rematch
          </button>
          <button type="button" className="focus-ring rounded border border-line px-4 py-3 text-sm hover:border-accent" onClick={onReview}>
            Review the table
          </button>
          <button type="button" className="focus-ring rounded border border-line px-4 py-3 text-sm hover:border-accent" onClick={goHome}>
            New game
          </button>
        </div>
      </div>
    </div>
  );
}
