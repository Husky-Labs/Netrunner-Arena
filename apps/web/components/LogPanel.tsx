import type { PlayerView } from "@netrunner/engine";
import { describeEvent } from "../lib/labels";
import type { LogEntry } from "../lib/store";

/**
 * Every GameEvent as a readable line, newest last, scrollable (spec §10.1).
 * No heading of its own — it's mounted inside `HistoryDrawer` (the
 * always-open log this session shipped earlier has been replaced by a
 * togglable drawer per the redesign) and, in miniature, inside
 * `ContextPanel`'s idle state; both of those supply their own chrome/title.
 */
export function LogPanel({ view, log, className }: { view: PlayerView; log: LogEntry[]; className?: string }) {
  return (
    <div className={`flex h-full flex-col gap-1 overflow-y-auto text-xs ${className ?? ""}`}>
      {log.map((entry, i) => (
        <div key={i} className="border-b border-line/50 pb-1 text-[#c3c9d6]">
          <span className="mr-1 text-[#6b7284]">T{entry.turnNumber}</span>
          {describeEvent(view, entry.event)}
        </div>
      ))}
    </div>
  );
}
