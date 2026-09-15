import { getCard, type CardCode } from "@netrunner/data";
import { CORP_CLICKS_PER_TURN, RUNNER_CLICKS_PER_TURN, type InstanceId, type PlayerView, type Side } from "@netrunner/engine";

/**
 * Plain-English explanations of the table's terms, shown as tooltips. Each
 * tip leads with the current numbers, then says what the term does, worded
 * for whoever is looking: "You have 2 tags" on your own readout, "The Runner
 * has 2 tags" on the opponent's. Costs match `packages/engine/src/actions/misc.ts`.
 */

export const BASE_CLICKS: Record<Side, number> = { corp: CORP_CLICKS_PER_TURN, runner: RUNNER_CLICKS_PER_TURN };
export const AGENDA_POINTS_TO_WIN = 7;

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

function sideName(side: Side): string {
  return side === "corp" ? "The Corp" : "The Runner";
}

function own(view: PlayerView, side: Side): boolean {
  return view.viewer === side;
}

/** "You have" or "The Corp has". */
function has(view: PlayerView, side: Side): string {
  return own(view, side) ? "You have" : `${sideName(side)} has`;
}

/** `canGain`: the badge is the "gain 1 credit" shortcut right now. */
export function creditsTip(view: PlayerView, side: Side, canGain = false): string {
  const player = side === "corp" ? view.corp : view.runner;
  const uses =
    side === "corp"
      ? "Credits pay for installing and playing cards, rezzing cards and advancing them."
      : `Credits pay for installing and playing cards, using icebreakers and trashing cards ${own(view, side) ? "you access" : "the Runner accesses"}.`;
  const shortcut = canGain ? " Press to gain 1 credit for a click." : "";
  return `${has(view, side)} ${plural(player.credits, "credit")}. ${uses}${shortcut}`;
}

export function clicksTip(view: PlayerView, side: Side): string {
  const clicks = side === "corp" ? view.corp.clicks : view.runner.clicks;
  const perTurn = BASE_CLICKS[side];
  const mine = own(view, side);
  let now: string;
  if (view.turn.activePlayer !== side) {
    now = mine ? `You get ${perTurn} clicks at the start of your turn.` : `${sideName(side)} gets ${perTurn} clicks at the start of their turn.`;
  } else if (clicks === 0) {
    now = "No clicks left this turn.";
  } else {
    now = `${has(view, side)} ${clicks} of ${Math.max(perTurn, clicks)} clicks left this turn.`;
  }
  const actions =
    side === "corp"
      ? "drawing, gaining a credit, installing, playing an operation and advancing a card each cost one."
      : "drawing, gaining a credit, installing, playing an event and making a run each cost one.";
  const endTurn = mine && view.turn.activePlayer === side && clicks > 0 ? " End Turn spends any left on credits." : "";
  return `${now} Clicks are actions: ${actions}${endTurn}`;
}

export function agendaTip(view: PlayerView, side: Side): string {
  const points = side === "corp" ? view.corp.agendaPoints : view.runner.agendaPoints;
  const mine = own(view, side);
  const how =
    side === "corp"
      ? mine
        ? "You score agendas by advancing them."
        : "The Corp scores agendas by advancing them."
      : mine
        ? "You steal agendas by accessing them on runs."
        : "The Runner steals agendas by accessing them on runs.";
  return `${has(view, side)} ${points} of ${AGENDA_POINTS_TO_WIN} agenda points. ${how} The first to ${AGENDA_POINTS_TO_WIN} wins.`;
}

export function memoryTip(view: PlayerView): string {
  const { available, used } = view.runner.memoryUnits;
  const free = available - used;
  const now = free <= 0 ? `No memory units (MU) free: all ${available} are in use.` : `${free} of ${available} memory units (MU) free.`;
  return `${now} Each installed program uses its MU cost. Installing a program without enough free MU means trashing programs to make room.`;
}

export function tagsTip(view: PlayerView, side: Side): string {
  if (side === "corp") {
    const tags = view.corp.tags;
    return `${has(view, side)} ${plural(tags, "tag")}. Tags on the Corp do nothing on their own; only cards that mention them care.`;
  }
  const tags = view.runner.tags;
  if (own(view, side)) {
    return tags > 0
      ? `You have ${plural(tags, "tag")}. While you're tagged, the Corp can spend a click and 2c to trash one of your resources. On your turn, remove a tag for a click and 2c.`
      : "You have no tags. While you have one, the Corp can spend a click and 2c to trash one of your resources.";
  }
  return tags > 0
    ? `The Runner has ${plural(tags, "tag")}. While they're tagged, you can spend a click and 2c to trash one of their resources. They can remove a tag for a click and 2c.`
    : "The Runner has no tags. While they have one, you can spend a click and 2c to trash one of their resources.";
}

export function linkTip(view: PlayerView): string {
  const mine = own(view, "runner");
  const strength = mine ? "your strength, along with the credits you spend" : "the Runner's strength, along with the credits they spend";
  return `${has(view, "runner")} ${view.runner.link} link. In a trace, link adds to ${strength}.`;
}

export function badPublicityTip(view: PlayerView): string {
  const amount = view.corp.badPublicity;
  const now = amount === 0 ? `${own(view, "corp") ? "You have" : "The Corp has"} no bad publicity.` : `${has(view, "corp")} ${amount} bad publicity.`;
  const effect = own(view, "corp")
    ? "Each point gives the Runner 1 credit to spend during each of their runs."
    : "Each point gives you 1 credit to spend during each of your runs.";
  return `${now} ${effect}`;
}

export function runCreditsTip(view: PlayerView): string {
  const amount = view.run?.runCredits ?? 0;
  const who = own(view, "runner") ? "you" : "the Runner";
  return `${plural(amount, "credit")} ${who} can spend only during this run. Any left are lost when it ends.`;
}

/** A scored (Corp) or stolen (Runner) agenda in a score area. */
export function scoredAgendaTip(view: PlayerView, side: Side, id: InstanceId): string | null {
  const code = view.cards[id]?.code;
  if (!code) return null;
  const def = getCard(code as CardCode);
  const points = "agendaPoints" in def ? def.agendaPoints : 0;
  const verb = side === "corp" ? "scored" : "stole";
  const who = own(view, side) ? "You" : sideName(side);
  return `${who} ${verb} ${def.title}: ${plural(points, "agenda point")} toward ${AGENDA_POINTS_TO_WIN}.`;
}
