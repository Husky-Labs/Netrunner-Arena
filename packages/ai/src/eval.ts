import { getCard, type CardCode } from "@netrunner/data";
import { maxHandSize, type InstanceId, type PlayerView, type RedactedCard, type Side } from "@netrunner/engine";
import type { Difficulty } from "./types.js";

/**
 * Weighted-sum evaluator (spec §9.2). All weights live here, in one object,
 * so they're inspectable and tunable without touching the policy logic.
 * Kept to the features spec §9.2 names explicitly, plus the diminishing-
 * returns credit curve it calls for — everything else (bluffing, opponent-
 * knowledge modeling) is Hard-difficulty scope not yet implemented; see
 * policy/*.ts.
 */
export const WEIGHTS = {
  // Shared
  agendaPointSelf: 40,
  agendaPointOpponent: -45,
  creditSqrt: 3,
  tagged: -8,

  // Corp
  corpCardsInHq: 0.1,
  /** Per card the Corp draws while HQ holds fewer than `CORP_HQ_CARDS_WANTED` (policy/corp.ts). Without it, drawing reads as a lost card from R&D. */
  corpDrawnCard: 2,
  /** A credit loaded on a rezzed card (Nico Campaign, Regolith Mining License), as a share of one in the pool: it takes turns or clicks to get out. */
  corpLoadedCredit: 0.5,
  corpInstalledIce: 3,
  /** Ice on Archives while no agenda is in it: it protects nothing yet. */
  corpInstalledIceArchives: 1,
  corpRezzedIceRemote: 8,
  corpRezzedIceCentral: 4,
  corpSafeScoringRemote: 25,
  corpRdSize: 0.3,
  corpAdvancement: 6,
  /** An advancement counter on a card that isn't an agenda (Urtica Cipher, Clearinghouse), up to `CORP_TRAP_ADVANCEMENT_WANTED` on a card. */
  corpTrapAdvancement: 1.5,
  /** Unrezzed ice the Corp couldn't afford to rez, in place of `corpInstalledIce`: the Runner walks past it. */
  corpUnaffordableIce: 1,
  /** Per resource the Runner has installed: it's what trashing one while the Runner is tagged takes away. */
  corpRunnerResource: -3,

  // Runner
  runnerBreakerCoverage: 6,
  runnerInstalledResource: 3,
  runnerGripSafety: 5,
  runnerUnrezzedRemoteCards: -2,
  runnerEstimatedRunCost: -0.5,
  /** Per kind of ice (Barrier, Code Gate, Sentry, or AI for all) the Runner's icebreakers break — the rig a Runner needs before iced servers can be run. */
  runnerIcebreakerType: 12,
  runnerInstalledProgramOrHardware: 1.5,
} as const;

const WIN_SCORE = 1_000_000;
/** Drawing is worth `corpDrawnCard` a card until HQ holds this many; more only fills the hand. */
export const CORP_HQ_CARDS_WANTED = 3;
/** Advancement counters worth having on a trap: past this a human Runner stays away from it. */
const CORP_TRAP_ADVANCEMENT_WANTED = 3;
const ICE_SUBTYPES = ["Barrier", "Sentry", "Code Gate"] as const;

function diminishingCredits(credits: number): number {
  return Math.sqrt(Math.max(0, credits)) * WEIGHTS.creditSqrt;
}

function cardDef(code: CardCode | null) {
  return code ? getCard(code) : null;
}

function cardsFor(view: PlayerView, ids: readonly InstanceId[]): RedactedCard[] {
  return ids.map((id) => view.cards[id]).filter((c): c is RedactedCard => !!c);
}

/**
 * Estimates whether a remote is safe from the Runner breaking in this turn
 * — spec §9.2 names this "the central Corp concept" and asks for an
 * explicit function. Heuristic: any unrezzed ice is an unknown (scary)
 * quantity; rezzed ice is safe only if its strength exceeds what the
 * Runner's credits could plausibly pump through, roughly `credits / 2`
 * strength worth of pump (most SG pump abilities cost ~2 credits/point).
 */
export function remoteIsSafe(view: PlayerView, ice: readonly RedactedCard[]): boolean {
  if (ice.length === 0) return false;
  const runnerPumpBudget = Math.floor(view.runner.credits / 2);
  for (const card of ice) {
    if (!card.rezzed) return true; // unknown ice reads as a credible threat
    const def = cardDef(card.code);
    const strength = def && "strength" in def ? (def.strength ?? 0) : 0;
    if (strength > runnerPumpBudget) return true;
  }
  return false;
}

function rezCost(card: RedactedCard): number {
  const def = cardDef(card.code);
  return def && "cost" in def ? (def.cost ?? 0) : 0;
}

/**
 * The unrezzed ice in each server the Corp can afford to rez from its pool,
 * cheapest first. Each server is counted from the whole pool: the Runner
 * usually runs one.
 */
function affordableUnrezzedIce(view: PlayerView, ice: readonly RedactedCard[]): number {
  let budget = view.corp.credits;
  let count = 0;
  for (const cost of ice.filter((c) => !c.rezzed).map(rezCost).sort((a, b) => a - b)) {
    if (cost > budget) break;
    budget -= cost;
    count += 1;
  }
  return count;
}

function corpFeatures(view: PlayerView): number {
  let score = 0;
  score += view.corp.agendaPoints * WEIGHTS.agendaPointSelf;
  score += view.runner.agendaPoints * WEIGHTS.agendaPointOpponent;
  const installed = Object.values(view.corp.servers).flatMap((server) => cardsFor(view, [...server.ice, ...server.root]));
  const loaded = installed.reduce((sum, card) => sum + (card.rezzed ? card.counters.credit : 0), 0);
  score += diminishingCredits(view.corp.credits + loaded * WEIGHTS.corpLoadedCredit);
  score += view.corp.hq.length * WEIGHTS.corpCardsInHq;
  score += view.corp.rd.length * WEIGHTS.corpRdSize;
  score += view.runner.rig.resources.length * WEIGHTS.corpRunnerResource;
  if (view.runner.tags > 0) score -= WEIGHTS.tagged; // a corp benefits from the runner being tagged

  const archivesHoldsAgenda = cardsFor(view, [...view.corp.archivesFaceUp, ...view.corp.archivesFaceDown]).some(
    (c) => cardDef(c.code)?.typeCode === "agenda"
  );
  for (const [serverId, server] of Object.entries(view.corp.servers)) {
    const ice = cardsFor(view, server.ice);
    const rezzedCount = ice.filter((c) => c.rezzed).length;
    const affordable = affordableUnrezzedIce(view, ice);
    const unaffordable = ice.length - rezzedCount - affordable;
    // Even unrezzed ice deters runs, just by existing, if the Corp could rez it. Archives' ice guards nothing unless an agenda is in there.
    const iceWeight = serverId === "archives" && !archivesHoldsAgenda ? WEIGHTS.corpInstalledIceArchives : WEIGHTS.corpInstalledIce;
    score += (rezzedCount + affordable) * iceWeight + unaffordable * Math.min(iceWeight, WEIGHTS.corpUnaffordableIce);
    score += rezzedCount * (server.kind === "remote" ? WEIGHTS.corpRezzedIceRemote : WEIGHTS.corpRezzedIceCentral);
    if (server.kind === "remote" && server.root.length > 0 && remoteIsSafe(view, ice)) {
      score += WEIGHTS.corpSafeScoringRemote;
    }
    // Advancement counters are public tokens (spec §5.2) — reward progress
    // toward scoring, so the Corp bot doesn't just sit on cards in hand
    // instead of building a board. A trap's counters are worth less, and
    // only a few: a remote piling up counters is one a person won't run.
    for (const card of cardsFor(view, server.root)) {
      const advancement = card.counters.advancement;
      if (cardDef(card.code)?.typeCode === "agenda") score += advancement * WEIGHTS.corpAdvancement;
      else score += Math.min(advancement, CORP_TRAP_ADVANCEMENT_WANTED) * WEIGHTS.corpTrapAdvancement;
    }
  }
  return score;
}

function runnerBreakerSubtypes(view: PlayerView): Set<string> {
  const subtypes = new Set<string>();
  for (const id of view.runner.rig.programs) {
    const card = view.cards[id];
    const def = card?.code ? getCard(card.code) : null;
    if (def?.subtypes.includes("Icebreaker")) {
      for (const s of def.subtypes) if (s !== "Icebreaker") subtypes.add(s);
    }
  }
  return subtypes;
}

function runnerFeatures(view: PlayerView): number {
  let score = 0;
  score += view.runner.agendaPoints * WEIGHTS.agendaPointSelf;
  score += view.corp.agendaPoints * WEIGHTS.agendaPointOpponent;
  // The credit pool only: a run's own credits (`RunState.runCredits`, Overclock's) are gone when it ends, so they aren't lasting value.
  score += diminishingCredits(view.runner.credits);
  score += view.runner.tags * WEIGHTS.tagged;
  // Only up to hand size: the rest gets discarded at the end of the turn, so drawing past it gains nothing.
  score += Math.min(view.runner.grip.length, maxHandSize(view.runner)) * WEIGHTS.runnerGripSafety;
  score += view.runner.rig.resources.length * WEIGHTS.runnerInstalledResource;
  score += (view.runner.rig.programs.length + view.runner.rig.hardware.length) * WEIGHTS.runnerInstalledProgramOrHardware;

  const breakerSubtypes = runnerBreakerSubtypes(view);
  // Without this, a breaker's install only shows up as spent credits until the Corp rezzes ice it matches.
  score += breakerSubtypes.size * WEIGHTS.runnerIcebreakerType;
  let rezzedIceSubtypeCount = 0;
  let coveredSubtypeCount = 0;
  let estimatedRunCost = 0;
  for (const server of Object.values(view.corp.servers)) {
    for (const card of cardsFor(view, server.ice)) {
      if (!card.rezzed) {
        estimatedRunCost += 3; // unknown ice: assume a moderate tax
        continue;
      }
      const def = cardDef(card.code);
      if (!def) continue;
      estimatedRunCost += "strength" in def ? (def.strength ?? 0) : 0;
      for (const subtype of def.subtypes) {
        if (!ICE_SUBTYPES.includes(subtype as (typeof ICE_SUBTYPES)[number])) continue;
        rezzedIceSubtypeCount += 1;
        if (breakerSubtypes.has(subtype) || breakerSubtypes.has("AI")) coveredSubtypeCount += 1;
      }
    }
    if (server.kind === "remote") {
      estimatedRunCost += server.root.length > 0 ? 2 : 0;
      score += server.root.filter((id) => !view.cards[id]?.rezzed).length * WEIGHTS.runnerUnrezzedRemoteCards;
    }
  }
  const coverageRatio = rezzedIceSubtypeCount === 0 ? 1 : coveredSubtypeCount / rezzedIceSubtypeCount;
  score += coverageRatio * WEIGHTS.runnerBreakerCoverage;
  score += estimatedRunCost * WEIGHTS.runnerEstimatedRunCost;
  return score;
}

/** Weighted-sum evaluation of `view` from `side`'s perspective (spec §9.2). Terminal states dominate everything else. */
export function evaluate(view: PlayerView, side: Side): number {
  if (view.winner === side) return WIN_SCORE;
  if (view.winner !== null) return -WIN_SCORE;
  return side === "corp" ? corpFeatures(view) : runnerFeatures(view);
}

/** Grip cards the Easy Runner's evaluator values, at `runnerGripSafety` each. Without them it never drew with an empty grip, and any damage flatlined it (issue #61). */
export const EASY_RUNNER_GRIP_WANTED = 2;

/**
 * A myopic evaluator for the Easy Runner (spec §9.4: "greedy on the
 * evaluator" with no tactical awareness) — just the material score (agenda
 * points, credits, and a grip of up to `EASY_RUNNER_GRIP_WANTED` cards),
 * ignoring the tactical coverage terms. Terminal states still dominate.
 */
export function evaluateSimple(view: PlayerView, side: Side): number {
  if (view.winner === side) return WIN_SCORE;
  if (view.winner !== null) return -WIN_SCORE;
  const self = side === "corp" ? view.corp : view.runner;
  const opponent = side === "corp" ? view.runner : view.corp;
  const material = self.agendaPoints * WEIGHTS.agendaPointSelf + opponent.agendaPoints * WEIGHTS.agendaPointOpponent + diminishingCredits(self.credits);
  return side === "runner" ? material + Math.min(view.runner.grip.length, EASY_RUNNER_GRIP_WANTED) * WEIGHTS.runnerGripSafety : material;
}

/**
 * The evaluator a side plays with. The Easy Corp uses the full one: on
 * credits and agenda points alone, clicking for a credit always beat
 * installing ice, so it never built a board (issue #48). It is weakened by
 * its policy instead (policy/corp.ts).
 */
export function evaluatorFor(side: Side, difficulty: Difficulty): (view: PlayerView, side: Side) => number {
  return difficulty === "easy" && side === "runner" ? evaluateSimple : evaluate;
}
