"use client";

import type { Action, InstanceId, PlayerView } from "@netrunner/engine";
import { actionsForCard } from "../lib/actionMatch";
import { describeEvent } from "../lib/labels";
import type { LogEntry } from "../lib/store";
import { ActionMenu } from "./ActionMenu";
import { RunStatusPanel } from "./RunStatusPanel";

const RECENT_LOG_LINES = 6;

/**
 * The right column's single content switcher — replaces the old
 * permanently-visible LogPanel-plus-ActionMenu stack. Priority order: an
 * active run the human is deciding something in owns this space
 * (`RunStatusPanel`); otherwise a selected card owns it (`ActionMenu`,
 * unchanged behavior); otherwise it's idle — a handful of recent log lines
 * plus a button to open the full `HistoryDrawer`. Nothing here is new
 * store state; it's entirely derived from props already computed in
 * `page.tsx`.
 */
export function ContextPanel({
  view,
  actions,
  selectedCardId,
  onSelectCard,
  log,
  showEncounter,
  onOpenHistory,
}: {
  view: PlayerView;
  actions: Action[];
  selectedCardId: InstanceId | null;
  onSelectCard: (id: InstanceId | null) => void;
  log: LogEntry[];
  showEncounter: boolean;
  onOpenHistory: () => void;
}) {
  if (showEncounter) {
    return <RunStatusPanel view={view} actions={actions} selectedCardId={selectedCardId} onSelectCard={onSelectCard} />;
  }

  if (selectedCardId) {
    return (
      <ActionMenu view={view} cardId={selectedCardId} actions={actionsForCard(actions, selectedCardId)} onClose={() => onSelectCard(null)} />
    );
  }

  const recent = log.slice(-RECENT_LOG_LINES);

  return (
    <div className="flex h-full flex-col gap-2 rounded border border-line bg-panel p-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-[#9aa3b8]">Recent</span>
        <button type="button" className="focus-ring rounded border border-line px-2 py-1 text-[10px] hover:border-accent" onClick={onOpenHistory}>
          History
        </button>
      </div>
      {recent.length === 0 ? (
        <span className="text-xs text-[#7a8296]">Nothing has happened yet.</span>
      ) : (
        <div className="flex flex-col gap-1 overflow-y-auto text-xs">
          {recent.map((entry, i) => (
            <div key={i} className="border-b border-line/50 pb-1 text-[#c3c9d6]">
              <span className="mr-1 text-[#6b7284]">T{entry.turnNumber}</span>
              {describeEvent(view, entry.event)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
