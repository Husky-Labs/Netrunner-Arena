import type { Difficulty } from "@netrunner/ai";
import { getCard, type CardCode } from "@netrunner/data";
import {
  ACCESS_ORDER_DECK_OPTION,
  activeUniqueCopy,
  evaluateCondition,
  getCardScript,
  isRemoteId,
  type Action,
  type BreakAbility,
  type GameEvent,
  type GameState,
  type InstanceId,
  type PlayerView,
  type PumpAbility,
  type ServerId,
  type Side,
} from "@netrunner/engine";
import type { IdentityChoice } from "./deck";

export function serverLabel(serverId: ServerId): string {
  if (serverId === "hq") return "HQ";
  if (serverId === "rd") return "R&D";
  if (serverId === "archives") return "Archives";
  if (isRemoteId(serverId)) return `Remote ${Number(serverId.slice("remote-".length)) + 1}`;
  return serverId;
}

/** Why the Home screen's seed field can't start a game (see lib/seed.ts); `reproSeed` is set when it holds a pasted game-over string. */
export function invalidSeedLabel(maxSeed: number, reproSeed: number | null): string {
  if (reproSeed !== null) return `Enter just the seed, ${reproSeed}, then pick the side, difficulty and identities that string names.`;
  return `Seed must be a whole number from 0 to ${maxSeed}.`;
}

function titleOf(view: PlayerView, cardId: InstanceId): string {
  const card = view.cards[cardId];
  if (!card || !card.code) return "a card";
  return getCard(card.code as CardCode).title;
}

const ORDINALS = ["outermost", "2nd from outside", "3rd from outside"];

/** Prompts whose options carry their own label (see engine `choice` and `chooseCards`). */
const LABELED_PROMPT_KINDS: ReadonlySet<string> = new Set(["effect-choice", "effect-choice-subroutine", "choose-card", "choose-card-subroutine"]);

/**
 * A piece of ice as a Trojan host: its title when the viewer can see it, and
 * always the server it protects plus its position, since unrezzed ice all
 * reads "a card" and a server can stack several. Position counts from the
 * outside in, the order a run meets them.
 */
function hostIceLabel(view: PlayerView, iceId: InstanceId): string {
  const card = view.cards[iceId];
  const name = card?.code ? getCard(card.code as CardCode).title : "unrezzed ice";
  for (const [serverId, server] of Object.entries(view.corp.servers) as [ServerId, { ice: InstanceId[] }][]) {
    const index = server.ice.indexOf(iceId);
    if (index === -1) continue;
    const fromOutside = server.ice.length - 1 - index;
    const position = server.ice.length === 1 ? "" : `, ${ORDINALS[fromOutside] ?? `${fromOutside + 1}th from outside`}`;
    return `${name} (${serverLabel(serverId)}${position})`;
  }
  return name;
}

/** Where a card being chosen sits, when that helps tell options apart: the server for an installed Corp card, or Archives. */
function placeOf(view: PlayerView, cardId: InstanceId): string | null {
  const zone = view.cards[cardId]?.zone;
  if (!zone) return null;
  if (zone.kind === "server-ice" || zone.kind === "server-root") return serverLabel(zone.serverId);
  if (zone.kind === "archives") return "Archives";
  return null;
}

function isAgendaOrAsset(view: PlayerView, cardId: InstanceId): boolean {
  const code = view.cards[cardId]?.code;
  return !!code && ["agenda", "asset"].includes(getCard(code as CardCode).typeCode);
}

/** The agenda or asset installing `cardId` into `serverId` trashes to make room (CR §8.5.6), if any: a remote's root holds only one. */
function replacedByInstall(view: PlayerView, cardId: InstanceId, serverId: ServerId): InstanceId | null {
  if (!isAgendaOrAsset(view, cardId)) return null;
  return view.corp.servers[serverId]?.root.find((id) => isAgendaOrAsset(view, id)) ?? null;
}

/** "trashing the installed copy" when installing or rezzing unique `cardId` trashes the active copy (CR §10.1.1), else null. */
function uniqueCopyNote(view: PlayerView, cardId: InstanceId, state: "installed" | "rezzed"): string | null {
  return activeUniqueCopy(view, cardId) ? `trashing the ${state} copy` : null;
}

function clicksLabel(clicks: number): string {
  return `${clicks} click${clicks === 1 ? "" : "s"}`;
}

function costLabel(cost: { credits: number } | { virusCounters: number } | { clicks: number }): string {
  if ("credits" in cost) return `${cost.credits}c`;
  if ("virusCounters" in cost) return `${cost.virusCounters} virus counter${cost.virusCounters === 1 ? "" : "s"}`;
  return clicksLabel(cost.clicks);
}

/**
 * A break ability's cost with any discount applied (Marjanah is 1c cheaper
 * after a successful run). Discount conditions only read public facts, so
 * the viewer's own `PlayerView` is enough to evaluate them.
 */
function breakCostLabel(view: PlayerView, ability: BreakAbility): string {
  if (!("credits" in ability.cost) || !ability.costDiscount) return costLabel(ability.cost);
  const discounted = evaluateCondition(view as unknown as GameState, ability.costDiscount.condition);
  return `${discounted ? Math.max(0, ability.cost.credits - ability.costDiscount.amount) : ability.cost.credits}c`;
}

/** What one use of a boost adds, counting its per-icebreaker part (Unity gets +1 for each installed icebreaker). */
function boostAmount(view: PlayerView, ability: PumpAbility): number {
  if (!ability.strengthBoostPerInstalledIcebreaker) return ability.strengthBoost;
  const icebreakers = view.runner.rig.programs.filter((id) => {
    const code = view.cards[id]?.code;
    return code ? getCard(code as CardCode).subtypes.includes("Icebreaker") : false;
  }).length;
  return ability.strengthBoost + ability.strengthBoostPerInstalledIcebreaker * icebreakers;
}

/** The chosen subroutines of the ice being encountered, by number and text: `sub 2 ("End the run.")`. */
function subroutinesLabel(view: PlayerView, indices: readonly number[]): string {
  const run = view.run;
  const iceId = run && run.approachIndex >= 0 ? view.corp.servers[run.attackedServer]?.ice[run.approachIndex] : undefined;
  const code = iceId ? view.cards[iceId]?.code : null;
  const subroutines = code ? (getCardScript(code as CardCode)?.subroutines ?? []) : [];
  return indices.map((i) => `sub ${i + 1}${subroutines[i] ? ` ("${subroutines[i]!.text}")` : ""}`).join(" and ");
}

/** The trash cost of the card under an access-trash-decision prompt, when the viewer can see it and it has one. */
export function accessedTrashCost(view: PlayerView): number | null {
  const prompt = view.pendingPrompt;
  if (prompt?.kind !== "access-trash-decision" || !prompt.source) return null;
  const code = view.cards[prompt.source]?.code;
  if (!code) return null;
  const def = getCard(code as CardCode);
  return "trashCost" in def && typeof def.trashCost === "number" ? def.trashCost : null;
}

/** What the Runner has to pay a cost with: "3c", or "3c + 5c for this run" while the run has credits of its own (Overclock). */
export function runnerCreditsLabel(view: PlayerView): string {
  const runCredits = view.run?.runCredits ?? 0;
  return runCredits > 0 ? `${view.runner.credits}c + ${runCredits}c for this run` : `${view.runner.credits}c`;
}

/** What rezzing a card the viewer can see costs, including the run's rez-cost modifier on ice (Tread Lightly). */
function rezCost(view: PlayerView, cardId: InstanceId): number | null {
  const code = view.cards[cardId]?.code;
  if (!code) return null;
  const def = getCard(code as CardCode);
  if (!("cost" in def)) return null;
  const modifier = def.typeCode === "ice" ? (view.run?.rezCostModifier ?? 0) : 0;
  return Math.max(0, (def.cost ?? 0) + modifier);
}

type CardAbility = NonNullable<NonNullable<ReturnType<typeof getCardScript>>["abilities"]>[number];

function abilityOf(view: PlayerView, cardId: InstanceId, abilityIndex: number): CardAbility | undefined {
  const code = view.cards[cardId]?.code;
  return code ? getCardScript(code as CardCode)?.abilities?.[abilityIndex] : undefined;
}

/** "1 click, trash this" — empty for an ability that costs nothing. */
function abilityCostLabel(ability: CardAbility): string {
  const parts: string[] = [];
  if (ability.cost.clicks) parts.push(clicksLabel(ability.cost.clicks));
  if (ability.cost.credits) parts.push(`${ability.cost.credits}c`);
  if (ability.cost.trashSelf) parts.push("trash this");
  if (ability.cost.removeSelfFromGame) parts.push("remove this from the game");
  return parts.join(", ");
}

/** The memory units installing `cardId`, a program, needs freed by trashing installed programs first (CR §8.5.6c): 0 when it fits. */
function memoryToFree(view: PlayerView, cardId: InstanceId): number {
  const code = view.cards[cardId]?.code;
  const memory = view.runner?.memoryUnits;
  if (!code || !memory) return 0;
  const def = getCard(code as CardCode);
  if (def.typeCode !== "program") return 0;
  return Math.max(0, (def.memoryCost ?? 0) - (memory.available - memory.used));
}

/** "1 MU" for a program in the rig being chosen, e.g. which one to trash to make room. */
function memoryOf(view: PlayerView, cardId: InstanceId): string | null {
  const card = view.cards[cardId];
  if (card?.zone.kind !== "rig-program" || !card.code) return null;
  const def = getCard(card.code as CardCode);
  return def.typeCode === "program" ? `${def.memoryCost ?? 0} MU` : null;
}

/** A credit price for the end of a button: "2c", or "free". */
export function priceLabel(credits: number): string {
  return credits === 0 ? "free" : `${credits}c`;
}

/**
 * Where an install puts the card: "on HQ" for ice, which protects a server,
 * "in Remote 1" for a card in a server's root, "on Tithe (HQ, outermost)" for
 * a card hosted on ice. Null when the card has nowhere to choose.
 */
function installPlace(view: PlayerView, action: Extract<Action, { type: "click-install" }>): string | null {
  if (action.hostTarget) return `on ${hostIceLabel(view, action.hostTarget)}`;
  if (!action.destination) return null;
  const code = view.cards[action.cardId]?.code;
  const preposition = code && getCard(code as CardCode).typeCode === "ice" ? "on" : "in";
  if ("newRemote" in action.destination) return `${preposition} a new remote`;
  const replaced = replacedByInstall(view, action.cardId, action.destination.serverId);
  return `${preposition} ${serverLabel(action.destination.serverId)}${replaced ? `, trashing ${titleOf(view, replaced)}` : ""}`;
}

/**
 * One place in a card menu's install list, leading with where the card goes
 * since the button that opened the list already says Install: "HQ", "New
 * remote", "Remote 1, trashing Nico Campaign", "Unrezzed ice (HQ, outermost)".
 */
export function installChoiceLabel(view: PlayerView, action: Extract<Action, { type: "click-install" }>): string {
  if (action.hostTarget) {
    const host = hostIceLabel(view, action.hostTarget);
    return host.charAt(0).toUpperCase() + host.slice(1);
  }
  if (!action.destination) return titleOf(view, action.cardId);
  if ("newRemote" in action.destination) return "New remote";
  const replaced = replacedByInstall(view, action.cardId, action.destination.serverId);
  return `${serverLabel(action.destination.serverId)}${replaced ? `, trashing ${titleOf(view, replaced)}` : ""}`;
}

/** The detail under the button that opens an install list: how many places, and what they cost ("5 places · free", "3 places · 0–2c"). Unknown prices are left out. */
export function installMenuDetail(prices: readonly (number | null)[]): string {
  const places = `${prices.length} place${prices.length === 1 ? "" : "s"}`;
  const known = prices.filter((price): price is number => price !== null);
  if (known.length === 0) return places;
  const low = Math.min(...known);
  const high = Math.max(...known);
  return `${places} · ${low === high ? priceLabel(low) : `${low}–${high}c`}`;
}

/**
 * The detail line for your own "Draw 1 card" button when your deck is empty, or null. The draw
 * stays legal then (basic actions are always available, CR §5.2.7a), so the button says what
 * it will do: nothing for the Runner, a loss for the Corp (CR §1.7.2c).
 */
export function emptyDrawWarning(view: PlayerView): string | null {
  if (view.viewer === "runner") return view.runner.stack.length === 0 ? "your stack is empty" : null;
  return view.corp.rd.length === 0 ? "R&D is empty: drawing loses" : null;
}

/** Human-readable label for one legal Action, for buttons/menus. Never invents information not already implied by the action + the acting side's own PlayerView. */
export function describeAction(view: PlayerView, action: Action): string {
  switch (action.type) {
    case "click-credit":
      return "Gain 1 credit";
    case "click-draw":
      return "Draw 1 card";
    case "click-install": {
      const title = titleOf(view, action.cardId);
      const toFree = memoryToFree(view, action.cardId);
      const room = toFree > 0 ? `, trashing programs to free ${toFree} MU` : "";
      if (action.hostTarget) return `Install ${title} on ${hostIceLabel(view, action.hostTarget)}${room}`;
      if (!action.destination) {
        const note = uniqueCopyNote(view, action.cardId, "installed");
        return `Install ${title}${note ? `, ${note}` : ""}${room}`;
      }
      if ("newRemote" in action.destination) return `Install ${title} in a new remote server`;
      const replaced = replacedByInstall(view, action.cardId, action.destination.serverId);
      return `Install ${title} in ${serverLabel(action.destination.serverId)}${replaced ? `, trashing ${titleOf(view, replaced)}` : ""}`;
    }
    case "use-ability": {
      const title = titleOf(view, action.cardId);
      const ability = abilityOf(view, action.cardId, action.abilityIndex);
      const costs = ability && abilityCostLabel(ability) ? ` (${abilityCostLabel(ability)})` : "";
      return ability?.text ? `${title}: ${ability.text}${costs}` : `Use ${title}${costs}`;
    }
    case "click-advance":
      return `Advance ${titleOf(view, action.cardId)}`;
    case "click-trash-resource":
      return `Trash ${titleOf(view, action.targetId)} (tag response)`;
    case "click-remove-tag":
      return "Remove 1 tag";
    case "click-purge":
      return "Purge virus counters (all 3 clicks)";
    case "play":
      return `Play ${titleOf(view, action.cardId)}`;
    case "rez": {
      const cost = rezCost(view, action.cardId);
      const note = uniqueCopyNote(view, action.cardId, "rezzed");
      return `Rez ${titleOf(view, action.cardId)}${cost !== null ? ` (${cost}c)` : ""}${note ? `, ${note}` : ""}`;
    }
    case "score":
      return `Score ${titleOf(view, action.cardId)}`;
    case "pass":
      return "End turn";
    case "run":
      return `Run on ${serverLabel(action.serverId)}`;
    case "no-rez":
      return view.run?.phase === "approach-server" ? "Let the Runner in" : "Do not rez";
    case "break-subroutines": {
      const title = titleOf(view, action.breakerId);
      const code = view.cards[action.breakerId]?.code;
      const ability = code ? getCardScript(code as CardCode)?.breakAbilities?.[action.abilityIndex] : undefined;
      if (!ability) return `Break subroutines with ${title}`;
      const subs = action.subroutineIndices
        ? subroutinesLabel(view, action.subroutineIndices)
        : ability.maxSubs === 1
          ? "1 subroutine"
          : `up to ${ability.maxSubs} subroutines`;
      return `Break ${subs} with ${title} (${breakCostLabel(view, ability)})`;
    }
    case "pump-strength": {
      const title = titleOf(view, action.breakerId);
      const code = view.cards[action.breakerId]?.code;
      const ability = code ? getCardScript(code as CardCode)?.pumpAbilities?.[action.abilityIndex] : undefined;
      const boost = ability ? boostAmount(view, ability) : 0;
      const cost = ability ? costLabel(ability.cost) : "";
      return `${title}: ${boost >= 0 ? "+" : ""}${boost} strength (${cost})`;
    }
    case "continue-encounter":
      return "Continue (resolve unbroken subroutines)";
    case "jack-out":
      return "Jack out";
    case "continue-movement":
      // In Movement, `approachIndex` is still the ice just passed; anything inside it is still ahead.
      return view.run && view.run.approachIndex > 0 ? "Continue to the next ice" : "Continue to the server";
    case "resolve-prompt": {
      if (view.pendingPrompt?.kind === "mulligan") return action.optionId === "mulligan" ? "Mulligan" : "Keep hand";
      if (action.optionId === "trash") {
        const cost = accessedTrashCost(view);
        return cost !== null ? `Pay ${cost}c to trash` : "Pay to trash";
      }
      if (action.optionId === "trash-via-carnivore") return "Trash with Carnivore (2 cards from your grip)";
      if (action.optionId === "skip") return "Do not trash";
      if (action.optionId === null) return "Decline";
      const prompt = view.pendingPrompt;
      if (prompt?.kind === "access-order") {
        // The engine's label never names a root card, since it may be unrezzed; the viewer's own view says whether they can see it.
        if (action.optionId === ACCESS_ORDER_DECK_OPTION) {
          return (prompt.options as { id: string; label: string }[]).find((o) => o.id === action.optionId)?.label ?? "Access a card";
        }
        const zone = view.cards[action.optionId as InstanceId]?.zone;
        const where = zone?.kind === "server-root" ? ` in the root of ${serverLabel(zone.serverId)}` : "";
        return `Access ${titleOf(view, action.optionId as InstanceId)}${where}`;
      }
      if (prompt?.kind === "discard-to-hand-size" || prompt?.kind === "carnivore-grip-cost") {
        const verb = prompt.kind === "discard-to-hand-size" ? "Discard" : "Trash";
        return `${verb} ${titleOf(view, action.optionId as InstanceId)}`;
      }
      // Choice prompts carry a human-readable `label` per option straight
      // from the card script — `legalActions` drops it when building the
      // Action (it only keeps `optionId`), so recover it here from the
      // untouched prompt on the view instead of falling back to a generic
      // "Choose" for every option.
      if (prompt && LABELED_PROMPT_KINDS.has(prompt.kind)) {
        const option = (prompt.options as { id: string; label: string }[]).find((o) => o.id === action.optionId);
        if (option) {
          const runMatch = /^Run (.+)$/.exec(option.label);
          if (runMatch && runMatch[1]! in view.corp.servers) return `Run on ${serverLabel(runMatch[1] as ServerId)}`;
          const detail = placeOf(view, option.id as InstanceId) ?? memoryOf(view, option.id as InstanceId);
          return detail ? `${option.label} (${detail})` : option.label;
        }
      }
      return "Choose";
    }
  }
}

/** The heading over your turn's buttons. After the last click the turn waits only while an agenda can be scored. */
export function turnControlsHeading(actions: readonly Action[]): string {
  return actions.some((a) => a.type === "pass") ? "Score an agenda or end your turn" : "Choose an action";
}

/** The mulligan prompt's heading and what taking one does, for the player deciding (CR §1.6.6). */
export function mulliganPromptText(side: Side): { heading: string; detail: string } {
  const deck = side === "corp" ? "R&D" : "your stack";
  return {
    heading: "Your opening hand",
    detail: `Keep it, or take a mulligan: shuffle it into ${deck} and draw 5 new cards. You must keep the new hand.`,
  };
}

/**
 * A card menu button's short title and detail line: "Install" and "on HQ ·
 * 2c". The menu's header already names the card, so neither repeats it;
 * `describeAction`'s full wording stays the accessible name. `credits` is
 * what an install or play charges, priced by the caller from full state
 * (a Corp install cost isn't the printed cost), or null to leave it off.
 */
export function cardActionLabel(view: PlayerView, action: Action, credits: number | null): { title: string; detail: string | undefined } {
  const label = (title: string, ...details: (string | null | undefined)[]) => ({ title, detail: details.filter(Boolean).join(" · ") || undefined });
  const price = credits === null ? null : priceLabel(credits);
  switch (action.type) {
    case "click-install": {
      const toFree = memoryToFree(view, action.cardId);
      return label("Install", installPlace(view, action), uniqueCopyNote(view, action.cardId, "installed"), price, toFree > 0 ? `trash programs to free ${toFree} MU` : null);
    }
    case "play":
      return label("Play", price);
    case "rez": {
      const cost = rezCost(view, action.cardId);
      return label("Rez", cost === null ? null : priceLabel(cost), uniqueCopyNote(view, action.cardId, "rezzed"));
    }
    case "click-advance":
      return label("Advance");
    case "score":
      return label("Score");
    case "use-ability": {
      const ability = abilityOf(view, action.cardId, action.abilityIndex);
      return label("Use", ability?.text, ability && abilityCostLabel(ability));
    }
    case "click-trash-resource":
      return label("Trash", "tag response");
    default:
      return label(describeAction(view, action));
  }
}

/**
 * A break or boost button inside a breaker's own row in the run panel, where
 * the breaker's name is already shown ("+1 strength · 1c", "Break 1
 * subroutine · 2c", `Break sub 2 ("End the run.") · 1 click`).
 * `breakCreditCosts` are the engine's discounted costs from
 * `encounterBreakers`, so Marjanah reads 1c after a successful run.
 */
export function describeBreakerAction(view: PlayerView, action: Action, breakCreditCosts: readonly (number | null)[]): string {
  if (action.type !== "pump-strength" && action.type !== "break-subroutines") return describeAction(view, action);
  const code = view.cards[action.breakerId]?.code;
  const script = code ? getCardScript(code as CardCode) : undefined;
  if (action.type === "pump-strength") {
    const ability = script?.pumpAbilities?.[action.abilityIndex];
    if (!ability) return describeAction(view, action);
    const target = ability.target === "encounteredIce" ? "ice strength" : "strength";
    const boost = boostAmount(view, ability);
    return `${boost >= 0 ? "+" : ""}${boost} ${target} · ${costLabel(ability.cost)}`;
  }
  const ability = script?.breakAbilities?.[action.abilityIndex];
  if (!ability) return describeAction(view, action);
  const credits = breakCreditCosts[action.abilityIndex];
  const cost = credits !== null && credits !== undefined ? `${credits}c` : costLabel(ability.cost);
  const subs = action.subroutineIndices
    ? subroutinesLabel(view, action.subroutineIndices)
    : ability.maxSubs === 1
      ? "1 subroutine"
      : `up to ${ability.maxSubs} subroutines`;
  return `Break ${subs} · ${cost}`;
}

function sideLabel(side: unknown): string {
  return side === "corp" ? "Corp" : side === "runner" ? "Runner" : String(side);
}

/** `code` is the identity an event itself carries, e.g. `accessed` naming a card that has since gone back into hiding. */
function cardTitleForEvent(view: PlayerView, id: unknown, code: unknown): string | null {
  if (typeof id !== "string") return null;
  const card = view.cards[id as InstanceId];
  if (!card) return null;
  const known = card.code ?? (typeof code === "string" ? code : null);
  return known ? getCard(known as CardCode).title : "a facedown card";
}

/** Every card instance one GameEvent is "about" — for highlighting whatever just changed, not just describing it in the log. */
export function eventCardIds(event: GameEvent): InstanceId[] {
  const single = event.cardId ?? event.targetId ?? event.iceId ?? event.breakerId;
  const ids = [single, ...(Array.isArray(event.cardIds) ? event.cardIds : [])];
  return ids.filter((id): id is InstanceId => typeof id === "string");
}

/** Event kinds whose hyphenated name reads badly as words. */
const EVENT_WORDS: Record<string, string> = {
  "approached-server": "approached the server",
  "moved-to-hq": "moved to HQ",
  "moved-to-rd": "moved to R&D",
  "rd-shuffled": "R&D shuffled",
  "added-to-grip": "added to the grip",
  "archives-revealed": "Archives turned faceup",
  "jacked-out": "Runner jacked out",
};

/**
 * Human-readable log line for one GameEvent. GameEvent is intentionally a
 * loose `{ kind: string; [key: string]: unknown }` bag (spec §7.2's effect
 * vocabulary emits dozens of kinds) — rather than a bespoke template per
 * kind, this renders the kind as words plus whichever of its own fields are
 * useful, which stays correct as new event kinds are added by card scripts.
 * A few common kinds that read badly that way get their own sentence.
 */
export function describeEvent(view: PlayerView, event: GameEvent): string {
  const cardId = event.cardId ?? event.targetId ?? event.iceId ?? event.breakerId;
  const title = cardTitleForEvent(view, cardId, event.code);

  switch (event.kind) {
    case "trashed":
      if (event.unique) return `${title ?? "A card"} trashed: only one copy of a unique card can be active`;
      return `${sideLabel(typeof event.by === "string" ? event.by : event.side)} trashed ${title ?? "a card"}`;
    case "damage-trashed":
      return `Damage trashed ${title ?? "a card"} from the grip`;
    case "flatlined":
      return "Runner flatlined";
    case "hand-kept":
      return `The ${sideLabel(event.side)} kept their opening hand.`;
    case "mulligan-taken":
      return `The ${sideLabel(event.side)} took a mulligan and drew a new opening hand.`;
    case "chose": {
      const source = title ? ` (${title})` : "";
      return `${sideLabel(event.side)} chose: ${String(event.label)}${source}`;
    }
  }

  const words = EVENT_WORDS[event.kind] ?? event.kind.replace(/-/g, " ").replace(/\brd\b/g, "R&D").replace(/\bhq\b/g, "HQ");
  const bits: string[] = [];
  if (typeof event.side === "string") bits.push(sideLabel(event.side));
  if (typeof event.by === "string") bits.push(`by ${sideLabel(event.by)}`);
  if (title) bits.push(title);
  if (typeof event.amount === "number") bits.push(`x${event.amount}`);
  if (typeof event.successful === "boolean") bits.push(event.successful ? "successful" : "unsuccessful");
  if (typeof event.serverId === "string") bits.push(`on ${serverLabel(event.serverId as ServerId)}`);
  if (typeof event.agendaPoints === "number") bits.push(`(${event.agendaPoints} agenda point${event.agendaPoints === 1 ? "" : "s"})`);
  if (typeof event.accessCount === "number") bits.push(`· ${event.accessCount} card${event.accessCount === 1 ? "" : "s"} accessed`);
  if (event.stoleAgenda === true) bits.push("· agenda stolen");
  if (typeof event.index === "number" && event.kind === "subroutine-resolved") bits.push(`sub #${event.index + 1}`);
  return bits.length > 0 ? `${words} — ${bits.join(" ")}` : words;
}

function agendaPointsLabel(points: number): string {
  return `${points} agenda point${points === 1 ? "" : "s"}`;
}

/**
 * How a finished game was won, in a sentence. An agenda win gives the
 * winner's real total, which can pass 7 (a 2-pointer taken at 6 makes 8).
 * A Corp win short of 7 points, or with a flatline in the log, was a
 * flatline; a Runner win short of 7 was the Corp drawing from an empty R&D.
 */
export function winReason(state: GameState, log: readonly { event: GameEvent }[]): string {
  if (state.winner === "corp") {
    if (log.some((entry) => entry.event.kind === "flatlined") || state.corp.agendaPoints < 7) {
      return "The Runner was flatlined: more damage than cards in their grip.";
    }
    return `The Corp scored ${agendaPointsLabel(state.corp.agendaPoints)}.`;
  }
  if (state.winner === "runner") {
    if (state.runner.agendaPoints >= 7) return `The Runner stole ${agendaPointsLabel(state.runner.agendaPoints)}.`;
    return "The Corp had to draw from an empty R&D.";
  }
  return "Neither side won.";
}

/** Both identities by name, Corp first: "The Syndicate: Profit over Principle vs. The Catalyst: Convention Breaker". */
export function matchupLabel(identities: IdentityChoice): string {
  return `${getCard(identities.corp).title} vs. ${getCard(identities.runner).title}`;
}

/** The game-over repro string for bug reports. Card codes, not names, so it names each identity exactly. */
export function seedNote(game: { seed: number; humanSide: Side; difficulty: Difficulty; identities: IdentityChoice }): string {
  return `seed=${game.seed} you=${game.humanSide} vs ai=${game.difficulty} corp=${game.identities.corp} runner=${game.identities.runner}`;
}
