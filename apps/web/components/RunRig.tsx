"use client";

import { getCard, type CardCode } from "@netrunner/data";
import {
  effectiveBreakerStrength,
  encounterBreakers,
  getCardScript,
  type Action,
  type EncounterBreaker,
  type GameState,
  type InstanceId,
  type PlayerView,
} from "@netrunner/engine";
import { actionsForCard } from "../lib/actionMatch";
import { actionTip, breakerStrengthTip } from "../lib/controlTips";
import { describeBreakerAction } from "../lib/labels";
import { useGameStore } from "../lib/store";
import { cardImageUrl } from "./CardView";
import { WithTip } from "./Tip";

function clearHover(id: InstanceId) {
  const store = useGameStore.getState();
  if (store.hoveredCardId === id) store.setHoveredCard(null);
}

/** What kinds of ice a card's break abilities work on: "Breaks Barrier", or null for a card that only changes strength (Leech). */
function breaksText(code: CardCode): string | null {
  const abilities = getCardScript(code)?.breakAbilities ?? [];
  if (abilities.length === 0) return null;
  const subtypes = [...new Set(abilities.flatMap((a) => a.subtypeFilter ?? []))];
  return abilities.some((a) => !a.subtypeFilter) ? "Breaks any ice" : `Breaks ${subtypes.join(" or ")}`;
}

/**
 * The Runner's cards that break or change strength, as the rig row shows
 * them away from an encounter: each program with a break or boost ability
 * and its strength now. All of it is public.
 */
function rigBreakers(state: GameState, view: PlayerView): EncounterBreaker[] {
  return view.runner.rig.programs.flatMap((id) => {
    const code = view.cards[id]?.code;
    const script = code ? getCardScript(code as CardCode) : undefined;
    if (!script || ((script.breakAbilities ?? []).length === 0 && (script.pumpAbilities ?? []).length === 0)) return [];
    const strength = (script.breakAbilities ?? []).length > 0 ? effectiveBreakerStrength(state, id) : null;
    return [{ breakerId: id, strength, worksOnThisIce: true, blockedReason: null, breakCreditCosts: [] }];
  });
}

/**
 * One card in the rig row: its art, name, strength (against the ice's while
 * encountering), what it breaks, and for the Runner its break and boost
 * buttons or why it can't act. A card that works on the ice rises out of the
 * row; one that doesn't is dimmed. Hovering shows the card large.
 */
function BreakerTile({
  view,
  breaker,
  iceStrength,
  actions,
}: {
  view: PlayerView;
  breaker: EncounterBreaker;
  iceStrength: number | null;
  actions: Action[];
}) {
  const card = view.cards[breaker.breakerId];
  const code = (card?.code ?? null) as CardCode | null;
  const title = code ? getCard(code).title : "Icebreaker";
  const encountering = iceStrength !== null;
  const isRunner = view.viewer === "runner";
  const rowActions = isRunner && breaker.worksOnThisIce ? actionsForCard(actions, breaker.breakerId) : [];
  const strengthMet = breaker.strength === null || iceStrength === null || breaker.strength >= iceStrength;
  // The Runner's own reasons speak to them ("you have 2c"); the Corp only sees what kind of ice a card is for.
  const reason = isRunner || !breaker.worksOnThisIce ? breaker.blockedReason : null;
  const breaks = code ? breaksText(code) : null;

  return (
    <li
      className={`flex min-w-[11rem] max-w-[20rem] flex-[1_1_15rem] flex-col gap-1 rounded-lg border bg-panel/95 p-1.5 transition-[transform,opacity,border-color,box-shadow] duration-300 ${
        !encountering
          ? "border-line"
          : breaker.worksOnThisIce
            ? "-translate-y-2 border-runner-blue/60 shadow-[0_0_22px_rgba(0,209,255,0.22)]"
            : "border-line opacity-50"
      }`}
      onMouseEnter={() => useGameStore.getState().setHoveredCard(breaker.breakerId)}
      onMouseLeave={() => clearHover(breaker.breakerId)}
    >
      <div className="flex min-w-0 items-center gap-1.5">
        {code && (
          <div className="h-6 w-6 flex-shrink-0 overflow-hidden rounded-sm" aria-hidden>
            <img src={cardImageUrl(code)} alt="" referrerPolicy="no-referrer" className="h-[250%] w-full object-cover object-top" />
          </div>
        )}
        <span className="min-w-0 truncate text-xs font-semibold text-runner-blue">{title}</span>
        {breaker.strength !== null &&
          (encountering && breaker.worksOnThisIce ? (
            <WithTip tip={breakerStrengthTip(title, breaker.strength, iceStrength)} placement="top">
              {(anchor) => (
                <span
                  {...anchor}
                  tabIndex={0}
                  className={`focus-ring ml-auto flex-shrink-0 rounded-sm text-[11px] ${strengthMet ? "text-success" : "text-accent"}`}
                >
                  Strength {breaker.strength} · needs {iceStrength}
                </span>
              )}
            </WithTip>
          ) : (
            <span className="ml-auto flex-shrink-0 text-[11px] text-[#9aa3b8]">Strength {breaker.strength}</span>
          ))}
      </div>
      {/* While encountering, strength against the ice or why it doesn't work on it says enough. */}
      {breaks && !encountering && <span className="truncate text-[10px] text-[#7a8296]">{breaks}</span>}
      {rowActions.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {rowActions.map((action, i) => (
            <WithTip key={i} tip={actionTip(view, action)} placement="top">
              {(anchor) => (
                <button
                  {...anchor}
                  type="button"
                  aria-label={describeBreakerAction(view, action, breaker.breakCreditCosts)}
                  className="focus-ring whitespace-nowrap rounded border border-line bg-ink px-1 py-0.5 text-[11px] hover:border-runner-blue hover:text-runner-blue"
                  onClick={() => useGameStore.getState().requestAction(action)}
                >
                  {describeBreakerAction(view, action, breaker.breakCreditCosts, true)}
                </button>
              )}
            </WithTip>
          ))}
        </div>
      )}
      {reason && <span className="text-[10px] leading-snug text-[#9aa3b8]">{reason}</span>}
    </li>
  );
}

/**
 * The Runner's rig row along the bottom of the run scene (#109): every card
 * that can break or boost, for both players. While encountering ice, the ones
 * that work on it rise, each with its strength against the ice's and, for the
 * Runner, its break and boost buttons; the rest dim with what they break.
 * Elsewhere in the run it's the rig as it stands, which is what the Corp
 * weighs a rez against. It scrolls sideways when it's wider than the room.
 *
 * `encounterBreakers` and the strengths read the full `GameState`, not the
 * view. Everything they read is public: the rig and the Runner's credits
 * always, and the ice only once it's rezzed and being encountered.
 */
export function RunRig({ view, actions }: { view: PlayerView; actions: Action[] }) {
  const gameState = useGameStore((s) => s.gameState);
  const resolvingIceId = useGameStore((s) => s.resolvingIceId);
  if (!view.run || !gameState) return null;
  const status = view.run.phase === "encounter-ice" ? encounterBreakers(gameState) : null;
  // While subroutines are being revealed the encounter is over in the engine; there's nothing to break any more.
  const shownActions = resolvingIceId ? [] : actions;
  const breakers = status
    ? [...status.breakers].sort((a, b) => Number(b.worksOnThisIce) - Number(a.worksOnThisIce))
    : rigBreakers(gameState, view);
  if (breakers.length === 0) return null;
  return (
    <ul aria-label="The Runner's icebreakers" className="flex min-w-0 items-end gap-2 overflow-x-auto pb-1 pt-3">
      {breakers.map((breaker) => (
        <BreakerTile key={breaker.breakerId} view={view} breaker={breaker} iceStrength={status?.iceStrength ?? null} actions={shownActions} />
      ))}
    </ul>
  );
}
