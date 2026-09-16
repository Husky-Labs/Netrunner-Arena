"use client";

import { getCard, type CardCode } from "@netrunner/data";
import { encounterBreakers, getCardScript, type InstanceId, type PlayerView } from "@netrunner/engine";
import { subroutinesTip } from "../lib/controlTips";
import { useGameStore } from "../lib/store";
import { CardText } from "./CardText";
import { WithTip } from "./Tip";

function currentIce(view: PlayerView): InstanceId | null {
  const run = view.run;
  if (!run || run.approachIndex < 0) return null;
  const server = view.corp.servers[run.attackedServer];
  return server?.ice[run.approachIndex] ?? null;
}

/**
 * The `"approach-ice"`/`"encounter-ice"` side panel of `RunScene`, beside the
 * ice itself in `RunTunnel`: the current ice's subroutines, broken or not,
 * and for the Runner a line on where breaking stands. The breakers and their
 * buttons are in the rig row below (`RunRig`); Continue/Jack out in
 * `RunScene`'s footer. The panel scrolls when its content is taller than the
 * scene.
 *
 * `encounterBreakers` reads the full `GameState`, not the view. That's safe:
 * it only runs mid-encounter, when the ice is rezzed and everything it reads
 * (strengths, subtypes, the Runner's own credits and programs) is public.
 */
export function EncounterView({ view }: { view: PlayerView }) {
  const gameState = useGameStore((s) => s.gameState);
  const resolvingIceId = useGameStore((s) => s.resolvingIceId);
  const revealedSubroutineIndices = useGameStore((s) => s.revealedSubroutineIndices);
  const skipSubroutineReveal = useGameStore((s) => s.skipSubroutineReveal);

  const run = view.run;
  if (!run) return null;

  const iceId = currentIce(view);
  const iceCard = iceId ? view.cards[iceId] : null;
  const script = iceCard?.code ? getCardScript(iceCard.code as CardCode) : undefined;
  const broken = new Set(iceId ? (run.brokenSubroutines[iceId] ?? []) : []);
  const isResolving = iceId !== null && resolvingIceId === iceId;
  const justRevealed = new Set(isResolving ? revealedSubroutineIndices : []);
  const status = view.viewer === "runner" && gameState ? encounterBreakers(gameState) : null;

  return (
    <div className="flex min-w-0 flex-col gap-3">
        {iceCard && iceCard.code === null && <CardText text="Approaching unrezzed ice." className="text-xs text-[#9aa3b8]" />}

        {iceCard?.code && script?.subroutines && script.subroutines.length > 0 && (
          <div className="flex flex-col gap-1">
            <WithTip tip={subroutinesTip(status?.iceStrength ?? null)} placement="top">
              {(anchor) => (
                <span {...anchor} tabIndex={0} className="focus-ring self-start rounded-sm text-xs uppercase tracking-wide text-[#9aa3b8]">
                  {getCard(iceCard.code as CardCode).title}'s subroutines
                  {status && <span className="normal-case tracking-normal"> · strength {status.iceStrength}</span>}
                </span>
              )}
            </WithTip>
            <ul className="flex flex-col gap-1">
              {script.subroutines.map((sub, i) => {
                const isBroken = broken.has(i);
                const isJustRevealed = justRevealed.has(i);
                return (
                  <li
                    key={i}
                    className={`flex items-center gap-2 text-xs ${isJustRevealed ? "label-enter rounded bg-corp-red/10 px-1 -mx-1" : ""}`}
                  >
                    <span aria-hidden className="w-3 flex-shrink-0 text-center">
                      {isBroken ? "✓" : isJustRevealed ? "⚡" : "→"}
                    </span>
                    <span className="flex-shrink-0 text-[#7a8296]">{i + 1}</span>
                    <span className={isBroken ? "text-[#7a8296] line-through" : isJustRevealed ? "font-semibold text-corp-red" : ""}>
                      {isBroken ? "Broken: " : isJustRevealed ? "Resolved: " : "Unbroken: "}
                      {sub.text}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {status && !isResolving && (
          <span className={`text-xs ${status.unbrokenSubroutines === 0 ? "text-success" : "text-[#9aa3b8]"}`}>
            {status.unbrokenSubroutines === 0
              ? "Every subroutine is broken. Continue to get past this ice."
              : status.breakers.length === 0
                ? "You have no icebreakers installed. Continue lets the subroutines resolve."
                : "Break subroutines with your icebreakers below. Continue lets the unbroken ones resolve."}
          </span>
        )}

        {isResolving && (
          <button
            type="button"
            className="focus-ring flex items-center justify-between gap-3 rounded border border-corp-red/50 bg-ink/60 px-3 py-2 text-left text-xs text-[#9aa3b8] hover:border-corp-red"
            onClick={skipSubroutineReveal}
          >
            <span className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 flex-shrink-0 animate-pulse rounded-full bg-corp-red" aria-hidden />
              Resolving subroutines…
            </span>
            <span className="flex-shrink-0 text-corp-red">Skip ▸</span>
          </button>
        )}
    </div>
  );
}
