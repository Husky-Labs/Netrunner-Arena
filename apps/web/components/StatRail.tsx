import { getCard, type CardCode } from "@netrunner/data";
import type { CorpState, RedactedCard, RunnerState } from "@netrunner/engine";

function Pips({ count, max, label }: { count: number; max: number; label: string }) {
  return (
    <div className="flex items-center gap-1" aria-label={`${label}: ${count} of ${max}`}>
      <span className="text-[10px] uppercase tracking-wide text-[#9aa3b8]">{label}</span>
      <span className="flex gap-0.5">
        {Array.from({ length: max }).map((_, i) => (
          <span key={i} className={`h-2 w-2 rounded-full border border-line ${i < count ? "bg-accent" : "bg-transparent"}`} />
        ))}
      </span>
    </div>
  );
}

export function CorpStatBlock({
  corp,
  rdCount,
  hqCount,
  identityCard,
}: {
  corp: CorpState;
  rdCount: number;
  hqCount: number;
  /** The Corp's identity card — a redacted `null` code never happens for the viewer's own identity, but the type is shared with every other zone, so this stays defensive. */
  identityCard?: RedactedCard | null;
}) {
  const identityTitle = identityCard?.code ? getCard(identityCard.code as CardCode).title : null;
  return (
    <div className="flex flex-wrap items-center gap-3 rounded border border-corp-red/30 bg-panel px-3 py-2 text-xs">
      <span className="font-semibold text-corp-ice">Corp</span>
      {identityTitle && <span className="text-[10px] text-[#9aa3b8]">{identityTitle}</span>}
      <span>{corp.credits}c</span>
      <Pips count={corp.clicks} max={3} label="clicks" />
      <span>
        {corp.agendaPoints}/7 AP
      </span>
      <span>Tags: {corp.tags}</span>
      <span>BP: {corp.badPublicity}</span>
      <span>HQ: {hqCount}</span>
      <span>R&D: {rdCount}</span>
    </div>
  );
}

export function RunnerStatBlock({ runner, stackCount, gripCount }: { runner: RunnerState; stackCount: number; gripCount: number }) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded border border-runner-blue/30 bg-panel px-3 py-2 text-xs">
      <span className="font-semibold text-runner-rig">Runner</span>
      <span>{runner.credits}c</span>
      <Pips count={runner.clicks} max={4} label="clicks" />
      <span>{runner.agendaPoints}/7 AP</span>
      <span>Tags: {runner.tags}</span>
      <span>
        MU: {runner.memoryUnits.used}/{runner.memoryUnits.available}
      </span>
      <span>Link: {runner.link}</span>
      <span>Grip: {gripCount}</span>
      <span>Stack: {stackCount}</span>
      <span>Heap: {runner.heap.length}</span>
    </div>
  );
}
