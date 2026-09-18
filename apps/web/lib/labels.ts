import { getCard, type CardCode } from "@netrunner/data";
import {
  ACCESS_ORDER_DECK_OPTION,
  activeUniqueCopy,
  currentIceId,
  effectiveBreakerStrength,
  evaluateCondition,
  getCardScript,
  isEffectPrompt,
  isRemoteId,
  rezCostOf,
  supersededByActivating,
  type Action,
  type BreakAbility,
  type GameState,
  type InstanceId,
  type PlayerView,
  type PumpAbility,
  type ServerId,
  type Side,
} from "@netrunner/engine";
import { trashWhileAccessingCard } from "./actionMatch";

export function serverLabel(serverId: ServerId): string {
  if (serverId === "hq") return "HQ";
  if (serverId === "rd") return "R&D";
  if (serverId === "archives") return "Archives";
  if (isRemoteId(serverId)) return `Remote ${Number(serverId.slice("remote-".length)) + 1}`;
  return serverId;
}

/** Time since the game started, for a History line: "m:ss", or "h:mm:ss" from an hour on. */
export function elapsedLabel(elapsedMs: number): string {
  const total = Math.max(0, Math.floor(elapsedMs / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}` : `${minutes}:${seconds}`;
}

/** Why the Home screen's seed field can't start a game (see lib/seed.ts); `reproSeed` is set when it holds a pasted game-over string. */
export function invalidSeedLabel(maxSeed: number, reproSeed: number | null): string {
  if (reproSeed !== null) return `Enter just the seed, ${reproSeed}, then pick the side, difficulty and identities that string names.`;
  return `Seed must be a whole number from 0 to ${maxSeed}.`;
}

/** "with Carnivore (2 cards from your grip)": the card whose `trashWhileAccessing` ability the "trash-with-ability" option uses. */
function trashWithAbilityText(view: PlayerView): string {
  const card = trashWhileAccessingCard(view);
  return card ? `with ${card.title} (${card.gripCost} cards from your grip)` : "with a card's ability";
}

function titleOf(view: PlayerView, cardId: InstanceId): string {
  const card = view.cards[cardId];
  if (!card || !card.code) return "a card";
  return getCard(card.code as CardCode).title;
}

const ORDINALS = ["outermost", "2nd from outside", "3rd from outside"];

/** Prompts whose options carry their own label (see engine `choice` and `chooseCards`). */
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

/** The caption over a card-menu action's target shown beside the menu: the ice a Trojan goes on, or the card an install trashes. */
export function targetCaption(view: PlayerView, cardId: InstanceId, trashes: boolean): string {
  if (!trashes) return `Goes on ${hostIceLabel(view, cardId)}`;
  const serverId = (Object.keys(view.corp.servers) as ServerId[]).find((id) => view.corp.servers[id]!.root.includes(cardId));
  return `Trashes ${titleOf(view, cardId)}${serverId ? ` (${serverLabel(serverId)})` : ""}`;
}

/** Where a card being chosen sits, when that helps tell options apart: the server for an installed Corp card, or Archives. */
export function placeOf(view: PlayerView, cardId: InstanceId): string | null {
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

/**
 * What installing or rezzing `cardId` trashes at the next checkpoint: "trashing
 * the installed copy" for another copy of the same unique card (CR §10.1.1),
 * or the console it replaces by name (CR §10.1), else null.
 */
function supersededNote(view: PlayerView, cardId: InstanceId, state: "installed" | "rezzed"): string | null {
  const superseded = supersededByActivating(view, cardId);
  if (!superseded) return null;
  return activeUniqueCopy(view, cardId) ? `trashing the ${state} copy` : `trashing ${titleOf(view, superseded)}`;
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

/** An installed icebreaker's strength right now, counting this run's boosts and its per-icebreaker bonus (Echelon); null for any other card. Everything it counts is public. */
export function breakerStrength(view: PlayerView, cardId: InstanceId): number | null {
  const card = view.cards[cardId];
  if (card?.zone.kind !== "rig-program" || !card.code) return null;
  if (!getCard(card.code as CardCode).subtypes.includes("Icebreaker")) return null;
  return effectiveBreakerStrength(view as unknown as GameState, cardId);
}

/** What the Corp's basic action to trash a resource while the Runner is tagged costs, besides a click. */
const TRASH_RESOURCE_CREDITS = 2;

/** The chosen subroutines of the ice being encountered, by number and text: `sub 2 ("End the run.")`, or by number alone: `sub 2`. */
function subroutinesLabel(view: PlayerView, indices: readonly number[], withText = true): string {
  const iceId = currentIceId(view);
  const code = iceId ? view.cards[iceId]?.code : null;
  const subroutines = code ? (getCardScript(code as CardCode)?.subroutines ?? []) : [];
  return indices.map((i) => `sub ${i + 1}${withText && subroutines[i] ? ` ("${subroutines[i]!.text}")` : ""}`).join(" and ");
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
  return "cost" in def ? rezCostOf(view, def) : null;
}

type CardAbility = NonNullable<NonNullable<ReturnType<typeof getCardScript>>["abilities"]>[number];

export function abilityOf(view: PlayerView, cardId: InstanceId, abilityIndex: number): CardAbility | undefined {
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

/** The card an install trashes to make room (the asset an agenda replaces in a remote), for marking it on the table; null when it trashes nothing. */
export function installTrashes(view: PlayerView, action: Extract<Action, { type: "click-install" }>): InstanceId | null {
  return action.destination && "serverId" in action.destination ? replacedByInstall(view, action.cardId, action.destination.serverId) : null;
}

/** What the opponent's-turn readout says while the AI has moves queued: the move on screen, or, while the AI waits for the human to dismiss their own run's result, that. */
export function aiPlaybackLabel(stepLabel: string | null, waitingForDismiss: boolean): string {
  if (waitingForDismiss) return "Dismiss the result to continue";
  return stepLabel ?? "thinking…";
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
        const note = supersededNote(view, action.cardId, "installed");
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
      return `Trash ${titleOf(view, action.targetId)} (Runner is tagged) · ${priceLabel(TRASH_RESOURCE_CREDITS)}`;
    case "click-remove-tag":
      return "Remove 1 tag";
    case "click-purge":
      return "Purge virus counters (3 clicks)";
    case "play":
      return `Play ${titleOf(view, action.cardId)}`;
    case "rez": {
      const cost = rezCost(view, action.cardId);
      const note = supersededNote(view, action.cardId, "rezzed");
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
      if (action.optionId === "trash-with-ability") return `Trash ${trashWithAbilityText(view)}`;
      if (action.optionId === "skip") return "Do not trash";
      if (action.optionId === null) return "Decline";
      const prompt = view.pendingPrompt;
      if (prompt?.kind === "access-order") {
        // The engine's label never names a root card, since it may be unrezzed; the viewer's own view says whether they can see it.
        if (action.optionId === ACCESS_ORDER_DECK_OPTION) {
          return prompt.options.find((o) => o.id === action.optionId)?.label ?? "Access a card";
        }
        const zone = view.cards[action.optionId as InstanceId]?.zone;
        const where = zone?.kind === "server-root" ? ` in the root of ${serverLabel(zone.serverId)}` : "";
        return `Access ${titleOf(view, action.optionId as InstanceId)}${where}`;
      }
      if (prompt?.kind === "discard-to-hand-size" || prompt?.kind === "grip-trash-cost") {
        const verb = prompt.kind === "discard-to-hand-size" ? "Discard" : "Trash";
        return `${verb} ${titleOf(view, action.optionId as InstanceId)}`;
      }
      // Choice prompts carry a human-readable `label` per option straight
      // from the card script — `legalActions` drops it when building the
      // Action (it only keeps `optionId`), so recover it here from the
      // untouched prompt on the view instead of falling back to a generic
      // "Choose" for every option.
      if (prompt && isEffectPrompt(prompt)) {
        const option = prompt.options.find((o) => o.id === action.optionId);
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

/**
 * The pill under the AI's status line: whose turn it is. Not who is acting
 * right now — the Corp rezzing ice or answering a prompt inside your own run
 * doesn't take the turn from you (#115). The status line above the pill is
 * what says the opponent is deciding something.
 */
export function turnPillText(view: Pick<PlayerView, "turn">, humanSide: Side): string {
  const owner = view.turn.activePlayer;
  if (owner === humanSide) return "Your turn";
  return owner === "corp" ? "Corp's turn" : "Runner's turn";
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
 * The prompt bar's text for picking cards from the hand (`HandPickPrompt`):
 * a heading when the bar supplies its own (a discard or Carnivore's cost are
 * owed in full, so they name the total), the hint, and the commit button.
 */
export function handPickText(
  pick: { kind: "discard" | "grip-cost" | "choose"; limit: number; exact: boolean; cardAction: string | null; costOf?: string | null },
  picked: number
): { heading: string | null; hint: string; button: string } {
  const cards = (n: number) => `${n} card${n === 1 ? "" : "s"}`;
  const heading =
    pick.kind === "discard"
      ? `Discard ${cards(pick.limit)}: you're over your maximum hand size.`
      : pick.kind === "grip-cost"
        ? `${pick.costOf ? `${pick.costOf}: t` : "T"}rash ${cards(pick.limit)} from your grip.`
        : null;
  const counted = pick.exact ? ` (${picked} of ${pick.limit} picked)` : picked > 0 ? ` (${picked} picked)` : "";
  const hint = picked < pick.limit ? `Click cards in your hand to pick them${counted}.` : "Click a picked card to put it back.";
  if (pick.exact && picked < pick.limit) return { heading, hint, button: `Pick ${pick.limit - picked} more` };
  if (picked === 0) return { heading, hint, button: "Pick a card" };
  const n = pick.exact ? pick.limit : picked;
  const verb = pick.kind === "discard" ? "discard" : pick.kind === "grip-cost" ? "trash" : pick.cardAction;
  const button =
    verb === "discard"
      ? `Discard ${cards(n)}`
      : verb === "trash"
        ? `Trash ${cards(n)}`
        : verb === "moveToRD"
          ? `Shuffle ${cards(n)} into R&D`
          : `Choose ${cards(n)}`;
  return { heading, hint, button };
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
      return label(
        "Install",
        installPlace(view, action),
        supersededNote(view, action.cardId, "installed"),
        price,
        toFree > 0 ? `trash programs to free ${toFree} MU` : null
      );
    }
    case "play":
      return label("Play", price);
    case "rez": {
      const cost = rezCost(view, action.cardId);
      return label("Rez", cost === null ? null : priceLabel(cost), supersededNote(view, action.cardId, "rezzed"));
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
      return label("Trash", "Runner is tagged", priceLabel(TRASH_RESOURCE_CREDITS));
    default:
      return label(describeAction(view, action));
  }
}

type PromptAction = Extract<Action, { type: "resolve-prompt" }>;

/**
 * Where a card a prompt offers sits, so its option isn't named the same as
 * the card itself on the table: `phrase` for the name ("in R&D"), `keyword`
 * to tell whether a label already says it.
 */
function optionZone(view: PlayerView, cardId: InstanceId): { phrase: string; keyword: string } | null {
  const zone = view.cards[cardId]?.zone;
  if (!zone) return null;
  switch (zone.kind) {
    case "hq":
      return { phrase: "in HQ", keyword: "HQ" };
    case "rd":
      return { phrase: "in R&D", keyword: "R&D" };
    case "archives":
      return { phrase: "in Archives", keyword: "Archives" };
    case "grip":
      return { phrase: `in ${view.viewer === "runner" ? "your" : "the Runner's"} grip`, keyword: "grip" };
    case "stack":
      return { phrase: `in ${view.viewer === "runner" ? "your" : "the Runner's"} stack`, keyword: "stack" };
    case "heap":
      return { phrase: `in ${view.viewer === "runner" ? "your" : "the Runner's"} heap`, keyword: "heap" };
    case "server-ice":
      return { phrase: `on ${serverLabel(zone.serverId)}`, keyword: serverLabel(zone.serverId) };
    case "server-root":
      return { phrase: `in ${serverLabel(zone.serverId)}`, keyword: serverLabel(zone.serverId) };
    case "rig-program":
    case "rig-hardware":
    case "rig-resource":
      return { phrase: "installed", keyword: "installed" };
    case "corp-score":
    case "runner-score":
      return { phrase: "in a score area", keyword: "score" };
    default:
      return null;
  }
}

/** One prompt option's accessible name, before duplicates are told apart. */
function promptOptionLabel(view: PlayerView, action: PromptAction): string {
  const text = describeAction(view, action);
  const prompt = view.pendingPrompt;
  if (prompt?.kind === "access-trash-decision" && prompt.source) {
    const title = titleOf(view, prompt.source);
    if (action.optionId === "trash" || action.optionId === "skip") return `${text} ${title}`;
    if (action.optionId === "trash-with-ability") return `Trash ${title} ${trashWithAbilityText(view)}`;
  }
  const cardId = action.optionId as InstanceId | null;
  if (cardId === null || !view.cards[cardId]) return text;
  const title = titleOf(view, cardId);
  // A bare title ("Brân 1.0", "Tithe (Remote 1)") is also the card's own name on the table, and doesn't say it's a choice.
  const named = text === title || text.startsWith(`${title} (`) ? `Choose ${text}` : text;
  const zone = optionZone(view, cardId);
  if (!zone || named.replace(title, "").includes(zone.keyword)) return named;
  return `${named} (${zone.phrase})`;
}

/**
 * The accessible names of a prompt's options, in `actions` order, each one
 * distinct: "Choose Brân 1.0 (in R&D)", "Discard Sure Gamble (in your grip)",
 * "Pay 2c to trash Nico Campaign". A card option says it's a choice and where
 * the card is, so it never shares a name with the card on the table or in the
 * hand; options that would still read the same (two copies of a card) are
 * numbered in order: "(in R&D, 2 of 3)". Buttons keep `describeAction`'s
 * shorter text on screen.
 */
export function promptOptionLabels(view: PlayerView, actions: readonly PromptAction[]): string[] {
  const labels = actions.map((action) => promptOptionLabel(view, action));
  const totals = new Map<string, number>();
  for (const label of labels) totals.set(label, (totals.get(label) ?? 0) + 1);
  const seen = new Map<string, number>();
  return labels.map((label) => {
    const total = totals.get(label) ?? 1;
    if (total === 1) return label;
    const nth = (seen.get(label) ?? 0) + 1;
    seen.set(label, nth);
    const count = `${nth} of ${total}`;
    return label.endsWith(")") ? `${label.slice(0, -1)}, ${count})` : `${label} (${count})`;
  });
}

/**
 * A break or boost button inside a breaker's own row in the run panel, where
 * the breaker's name is already shown ("+1 strength · 1c", "Break 1
 * subroutine · 2c", `Break sub 2 ("End the run.") · 1 click`).
 * `breakCreditCosts` are the engine's discounted costs from
 * `encounterBreakers`, so Marjanah reads 1c after a successful run.
 * `numbersOnly` leaves out the subroutines' text ("Break sub 2 · 1c"), for a
 * button beside a numbered list of them.
 */
export function describeBreakerAction(view: PlayerView, action: Action, breakCreditCosts: readonly (number | null)[], numbersOnly = false): string {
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
    ? subroutinesLabel(view, action.subroutineIndices, !numbersOnly)
    : ability.maxSubs === 1
      ? "1 subroutine"
      : `up to ${ability.maxSubs} subroutines`;
  return `Break ${subs} · ${cost}`;
}

/** Who did something, to the viewer: "You" for their own side. */
