import type { PlayerView } from "@netrunner/engine";
import { describeEvent, elapsedLabel } from "../lib/labels";
import type { LogEntry } from "../lib/store";

/**
 * Every GameEvent as a readable line, newest first, scrollable (spec §10.1),
 * stamped with the time since the game started and the turn.
 * No heading of its own — it's mounted inside `HistoryDrawer` (the
 * always-open log this session shipped earlier has been replaced by a
 * togglable drawer per the redesign), which supplies its own chrome/title.
 * Events `describeEvent` leaves out (bookkeeping, zero amounts) get no line.
 */
export function LogPanel({ view, log, className }: { view: PlayerView; log: LogEntry[]; className?: string }) {
  const lines = log.flatMap((entry, i) => {
    const text = describeEvent(view, entry.event);
    return text === null ? [] : [{ entry, i, text }];
  });
  return (
    <div className={`flex h-full flex-col gap-1 overflow-y-auto text-xs ${className ?? ""}`}>
      {lines.reverse().map(({ entry, i, text }) => (
        <div key={i} className="border-b border-line/50 pb-1 text-[#c3c9d6]">
          <span className="tabular-nums text-[#6b7284]">
            {elapsedLabel(entry.elapsedMs)} · T{entry.turnNumber}
          </span>{" "}
          {text}
        </div>
      ))}
    </div>
  );
}
