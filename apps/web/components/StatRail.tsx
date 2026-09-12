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

/** One boxed number — credits/clicks/bad-pub/tags as a bordered tile rather than inline text, matching the comp's stat-tile treatment. */
function StatTile({ value, label, tone }: { value: number | string; label: string; tone: "corp" | "runner" | "neutral" }) {
  const border = tone === "corp" ? "border-corp-red/50" : tone === "runner" ? "border-runner-blue/50" : "border-line";
  const text = tone === "corp" ? "text-corp-red" : tone === "runner" ? "text-runner-blue" : "text-[#e7e9ee]";
  return (
    <div className={`flex flex-col items-center rounded border ${border} bg-ink/60 px-2 py-1 leading-none`}>
      <span className={`text-sm font-bold ${text}`}>{value}</span>
      <span className="mt-0.5 text-[9px] uppercase tracking-wide text-[#7a8296]">{label}</span>
    </div>
  );
}

function IdentityAvatar({ card, tone }: { card: RedactedCard | null | undefined; tone: "corp" | "runner" }) {
  const def = card?.code ? getCard(card.code as CardCode) : null;
  const ring = tone === "corp" ? "border-corp-red/60" : "border-runner-blue/60";
  if (!def) return <div className={`h-10 w-10 flex-shrink-0 rounded-full border-2 ${ring} bg-panel`} />;
  return (
    <img
      src={`https://card-images.netrunnerdb.com/v2/medium/${def.code}.jpg`}
      alt=""
      aria-hidden
      loading="lazy"
      referrerPolicy="no-referrer"
      className={`h-10 w-10 flex-shrink-0 rounded-full border-2 ${ring} object-cover object-top`}
    />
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
      <IdentityAvatar card={identityCard} tone="corp" />
      <div className="flex flex-col">
        <span className="font-semibold text-corp-ice">Corp</span>
        {identityTitle && <span className="text-[10px] text-[#9aa3b8]">{identityTitle}</span>}
      </div>
      <StatTile value={`${corp.credits}c`} label="Credits" tone="corp" />
      <StatTile value={`${corp.agendaPoints}/7`} label="Agenda" tone="corp" />
      <StatTile value={corp.badPublicity} label="Bad Pub" tone="corp" />
      <Pips count={corp.clicks} max={3} label="clicks" />
      <span className="text-[#9aa3b8]">Tags: {corp.tags}</span>
      <span className="text-[#9aa3b8]">HQ: {hqCount}</span>
      <span className="text-[#9aa3b8]">R&D: {rdCount}</span>
    </div>
  );
}

export function RunnerStatBlock({
  runner,
  stackCount,
  gripCount,
  identityCard,
}: {
  runner: RunnerState;
  stackCount: number;
  gripCount: number;
  /** The Runner's identity card — same defensive-null reasoning as `CorpStatBlock.identityCard`. */
  identityCard?: RedactedCard | null;
}) {
  const identityTitle = identityCard?.code ? getCard(identityCard.code as CardCode).title : null;
  return (
    <div className="flex flex-wrap items-center gap-3 rounded border border-runner-blue/30 bg-panel px-3 py-2 text-xs">
      <IdentityAvatar card={identityCard} tone="runner" />
      <div className="flex flex-col">
        <span className="font-semibold text-runner-rig">Runner</span>
        {identityTitle && <span className="text-[10px] text-[#9aa3b8]">{identityTitle}</span>}
      </div>
      <StatTile value={`${runner.credits}c`} label="Credits" tone="runner" />
      <StatTile value={`${runner.memoryUnits.available - runner.memoryUnits.used}`} label="MU Free" tone="runner" />
      <StatTile value={runner.tags} label="Tags" tone="runner" />
      <Pips count={runner.clicks} max={4} label="clicks" />
      <span className="text-[#9aa3b8]">{runner.agendaPoints}/7 AP</span>
      <span className="text-[#9aa3b8]">Link: {runner.link}</span>
      <span className="text-[#9aa3b8]">Grip: {gripCount}</span>
      <span className="text-[#9aa3b8]">Stack: {stackCount}</span>
      <span className="text-[#9aa3b8]">Heap: {runner.heap.length}</span>
    </div>
  );
}
