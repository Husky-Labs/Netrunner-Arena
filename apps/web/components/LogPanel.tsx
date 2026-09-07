import type { PlayerView } from "@netrunner/engine";
import { describeEvent } from "../lib/labels";
import type { LogEntry } from "../lib/store";

/** Right panel: every GameEvent as a readable line, newest last, scrollable (spec §10.1). */
export function LogPanel({ view, log }: { view: PlayerView; log: LogEntry[] }) {
  return (
    <div className="flex h-full flex-col gap-1 overflow-hidden rounded border border-line bg-panel p-2">
      <span className="text-xs font-semibold uppercase tracking-wide text-[#9aa3b8]">Log</span>
      <div className="flex flex-1 flex-col gap-1 overflow-y-auto text-xs">
        {log.map((entry, i) => (
          <div key={i} className="border-b border-line/50 pb-1 text-[#c3c9d6]">
            <span className="mr-1 text-[#6b7284]">T{entry.turnNumber}</span>
            {describeEvent(view, entry.event)}
          </div>
        ))}
      </div>
    </div>
  );
}
