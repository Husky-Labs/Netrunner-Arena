"use client";

import { isRemoteId, type Action, type InstanceId, type PlayerView, type ServerId } from "@netrunner/engine";
import { CardView } from "./CardView";
import { HandFan } from "./HandFan";
import { ServerTile } from "./ServerTile";

function orderedServerIds(view: PlayerView): ServerId[] {
  const ids = Object.keys(view.corp.servers) as ServerId[];
  const remotes = ids.filter(isRemoteId).sort((a, b) => Number(a.slice(7)) - Number(b.slice(7)));
  return [...remotes, "hq", "rd", "archives"];
}

export function CorpRow({
  view,
  actions,
  selectedCardId,
  onSelectCard,
  highlightedCardIds = EMPTY_SET,
  legalCardIds = EMPTY_SET,
}: {
  view: PlayerView;
  actions: Action[];
  selectedCardId: InstanceId | null;
  onSelectCard: (id: InstanceId | null) => void;
  highlightedCardIds?: ReadonlySet<InstanceId>;
  legalCardIds?: ReadonlySet<InstanceId>;
}) {
  return (
    <div className="flex gap-2 overflow-x-auto pb-2">
      {orderedServerIds(view).map((serverId) => (
        <ServerTile
          key={serverId}
          view={view}
          serverId={serverId}
          actions={actions}
          selectedCardId={selectedCardId}
          onSelectCard={onSelectCard}
          highlightedCardIds={highlightedCardIds}
          legalCardIds={legalCardIds}
        />
      ))}
    </div>
  );
}

const EMPTY_SET: ReadonlySet<InstanceId> = new Set();

export function RunnerZones({
  view,
  selectedCardId,
  onSelectCard,
  highlightedCardIds = EMPTY_SET,
  legalCardIds = EMPTY_SET,
  ownHand = false,
}: {
  view: PlayerView;
  selectedCardId: InstanceId | null;
  onSelectCard: (id: InstanceId | null) => void;
  highlightedCardIds?: ReadonlySet<InstanceId>;
  legalCardIds?: ReadonlySet<InstanceId>;
  /** True when this is the viewer's own grip (fanned) rather than the opponent's face-down one (plain row — fanning cards nobody can act on adds motion without information). */
  ownHand?: boolean;
}) {
  const rows: { label: string; ids: readonly InstanceId[] }[] = [
    { label: "Programs", ids: view.runner.rig.programs },
    { label: "Hardware", ids: view.runner.rig.hardware },
    { label: "Resources", ids: view.runner.rig.resources },
  ];
  return (
    <div className="flex flex-col gap-2">
      {rows.map((row) => (
        <div key={row.label} className="flex items-center gap-2">
          <span className="w-20 flex-shrink-0 text-[10px] uppercase tracking-wide text-[#9aa3b8]">{row.label}</span>
          <div className="flex flex-wrap gap-1">
            {row.ids.map((id) => {
              const card = view.cards[id];
              if (!card) return null;
              return (
                <CardView
                  key={id}
                  card={card}
                  selected={selectedCardId === id}
                  highlighted={highlightedCardIds.has(id)}
                  legal={legalCardIds.has(id)}
                  onClick={() => onSelectCard(selectedCardId === id ? null : id)}
                />
              );
            })}
          </div>
        </div>
      ))}
      <div className="flex items-center gap-2">
        <span className="w-20 flex-shrink-0 text-[10px] uppercase tracking-wide text-[#9aa3b8]">Grip</span>
        {ownHand ? (
          <HandFan
            view={view}
            selectedCardId={selectedCardId}
            onSelectCard={onSelectCard}
            highlightedCardIds={highlightedCardIds}
            legalCardIds={legalCardIds}
          />
        ) : (
          <div className="flex flex-wrap gap-1">
            {view.runner.grip.map((id) => {
              const card = view.cards[id];
              if (!card) return null;
              return (
                <CardView
                  key={id}
                  card={card}
                  selected={selectedCardId === id}
                  highlighted={highlightedCardIds.has(id)}
                  legal={legalCardIds.has(id)}
                  onClick={() => onSelectCard(selectedCardId === id ? null : id)}
                />
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export function CorpHand({
  view,
  selectedCardId,
  onSelectCard,
  highlightedCardIds = EMPTY_SET,
  legalCardIds = EMPTY_SET,
}: {
  view: PlayerView;
  selectedCardId: InstanceId | null;
  onSelectCard: (id: InstanceId | null) => void;
  highlightedCardIds?: ReadonlySet<InstanceId>;
  legalCardIds?: ReadonlySet<InstanceId>;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-20 flex-shrink-0 text-[10px] uppercase tracking-wide text-[#9aa3b8]">HQ</span>
      <div className="flex flex-wrap gap-1">
        {view.corp.hq.map((id) => {
          const card = view.cards[id];
          if (!card) return null;
          return (
            <CardView
              key={id}
              card={card}
              selected={selectedCardId === id}
              highlighted={highlightedCardIds.has(id)}
              legal={legalCardIds.has(id)}
              onClick={() => onSelectCard(selectedCardId === id ? null : id)}
            />
          );
        })}
      </div>
    </div>
  );
}
