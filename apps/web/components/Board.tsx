"use client";

import { isRemoteId, type Action, type InstanceId, type PlayerView, type ServerId } from "@netrunner/engine";
import { runActions } from "../lib/actionMatch";
import { describeAction, serverLabel } from "../lib/labels";
import { useGameStore } from "../lib/store";
import { CardView } from "./CardView";

function orderedServerIds(view: PlayerView): ServerId[] {
  const ids = Object.keys(view.corp.servers) as ServerId[];
  const remotes = ids.filter(isRemoteId).sort((a, b) => Number(a.slice(7)) - Number(b.slice(7)));
  return [...remotes, "hq", "rd", "archives"];
}

function ServerColumn({
  view,
  serverId,
  actions,
  selectedCardId,
  onSelectCard,
}: {
  view: PlayerView;
  serverId: ServerId;
  actions: Action[];
  selectedCardId: InstanceId | null;
  onSelectCard: (id: InstanceId | null) => void;
}) {
  const server = view.corp.servers[serverId];
  if (!server) return null;
  const run = view.run;
  const isAttacked = run?.attackedServer === serverId;
  const runAction = runActions(actions).find((a) => a.serverId === serverId);

  return (
    <div className={`flex w-28 flex-shrink-0 flex-col items-center gap-1 rounded border p-1 ${isAttacked ? "border-accent" : "border-line"}`}>
      <span className="text-[10px] font-semibold uppercase tracking-wide text-[#9aa3b8]">{serverLabel(serverId)}</span>
      <div className="flex flex-col-reverse gap-1">
        {server.root.map((id) => {
          const card = view.cards[id];
          if (!card) return null;
          return <CardView key={id} card={card} selected={selectedCardId === id} onClick={() => onSelectCard(selectedCardId === id ? null : id)} />;
        })}
      </div>
      <div className="flex flex-col gap-1">
        {server.ice.map((id) => {
          const card = view.cards[id];
          if (!card) return null;
          return <CardView key={id} card={card} selected={selectedCardId === id} onClick={() => onSelectCard(selectedCardId === id ? null : id)} />;
        })}
      </div>
      {runAction && (
        <button
          type="button"
          className="focus-ring mt-1 rounded border border-accent bg-ink px-2 py-1 text-[10px] text-accent hover:bg-accent hover:text-ink"
          onClick={() => useGameStore.getState().requestAction(runAction)}
        >
          {describeAction(view, runAction)}
        </button>
      )}
    </div>
  );
}

export function CorpRow({
  view,
  actions,
  selectedCardId,
  onSelectCard,
}: {
  view: PlayerView;
  actions: Action[];
  selectedCardId: InstanceId | null;
  onSelectCard: (id: InstanceId | null) => void;
}) {
  return (
    <div className="flex gap-2 overflow-x-auto pb-2">
      {orderedServerIds(view).map((serverId) => (
        <ServerColumn key={serverId} view={view} serverId={serverId} actions={actions} selectedCardId={selectedCardId} onSelectCard={onSelectCard} />
      ))}
    </div>
  );
}

export function RunnerZones({
  view,
  selectedCardId,
  onSelectCard,
}: {
  view: PlayerView;
  selectedCardId: InstanceId | null;
  onSelectCard: (id: InstanceId | null) => void;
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
              return <CardView key={id} card={card} selected={selectedCardId === id} onClick={() => onSelectCard(selectedCardId === id ? null : id)} />;
            })}
          </div>
        </div>
      ))}
      <div className="flex items-center gap-2">
        <span className="w-20 flex-shrink-0 text-[10px] uppercase tracking-wide text-[#9aa3b8]">Grip</span>
        <div className="flex flex-wrap gap-1">
          {view.runner.grip.map((id) => {
            const card = view.cards[id];
            if (!card) return null;
            return <CardView key={id} card={card} selected={selectedCardId === id} onClick={() => onSelectCard(selectedCardId === id ? null : id)} />;
          })}
        </div>
      </div>
    </div>
  );
}

export function CorpHand({
  view,
  selectedCardId,
  onSelectCard,
}: {
  view: PlayerView;
  selectedCardId: InstanceId | null;
  onSelectCard: (id: InstanceId | null) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-20 flex-shrink-0 text-[10px] uppercase tracking-wide text-[#9aa3b8]">HQ</span>
      <div className="flex flex-wrap gap-1">
        {view.corp.hq.map((id) => {
          const card = view.cards[id];
          if (!card) return null;
          return <CardView key={id} card={card} selected={selectedCardId === id} onClick={() => onSelectCard(selectedCardId === id ? null : id)} />;
        })}
      </div>
    </div>
  );
}
