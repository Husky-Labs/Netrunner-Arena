import type { PlayerView } from "@netrunner/engine";
import { describeEvent } from "../lib/eventText";
import { elapsedLabel } from "../lib/labels";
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
    // Two columns shared by every line (subgrid), so a long sentence wraps under itself, not under the time, and the times line up.
    <div className={`grid h-full grid-cols-[auto_1fr] content-start gap-x-2 gap-y-1 overflow-y-auto text-xs ${className ?? ""}`}>
      {lines.reverse().map(({ entry, i, text }) => (
        <div key={i} className="col-span-2 grid grid-cols-subgrid border-b border-line/50 pb-1 text-fg-soft">
          <span className="whitespace-nowrap tabular-nums text-fg-dim">
            {elapsedLabel(entry.elapsedMs)} · T{entry.turnNumber}
          </span>
          <span>{text}</span>
        </div>
      ))}
    </div>
  );
}
