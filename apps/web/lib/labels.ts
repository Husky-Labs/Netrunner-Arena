import { getCard, type CardCode } from "@netrunner/data";
import { getCardScript, isRemoteId, type Action, type GameEvent, type InstanceId, type PlayerView, type ServerId } from "@netrunner/engine";

export function serverLabel(serverId: ServerId): string {
  if (serverId === "hq") return "HQ";
  if (serverId === "rd") return "R&D";
  if (serverId === "archives") return "Archives";
  if (isRemoteId(serverId)) return `Remote ${Number(serverId.slice("remote-".length)) + 1}`;
  return serverId;
}

function titleOf(view: PlayerView, cardId: InstanceId): string {
  const card = view.cards[cardId];
  if (!card || !card.code) return "a card";
  return getCard(card.code as CardCode).title;
}

function costLabel(cost: { credits: number } | { virusCounters: number } | { clicks: number }): string {
  if ("credits" in cost) return `${cost.credits}c`;
  if ("virusCounters" in cost) return `${cost.virusCounters} virus counter${cost.virusCounters === 1 ? "" : "s"}`;
  return `${cost.clicks} [click]`;
}

/** Human-readable label for one legal Action, for buttons/menus. Never invents information not already implied by the action + the acting side's own PlayerView. */
export function describeAction(view: PlayerView, action: Action): string {
  switch (action.type) {
    case "click-credit":
      return "Gain 1 [credit]";
    case "click-draw":
      return "Draw 1 card";
    case "click-install": {
      const title = titleOf(view, action.cardId);
      if (!action.destination) return `Install ${title}`;
      const dest = "newRemote" in action.destination ? "a new remote server" : serverLabel(action.destination.serverId);
      const hostSuffix = action.hostTarget ? ` (hosted on ${titleOf(view, action.hostTarget)})` : "";
      return `Install ${title} in ${dest}${hostSuffix}`;
    }
    case "use-ability": {
      const title = titleOf(view, action.cardId);
      const code = view.cards[action.cardId]?.code;
      const ability = code ? getCardScript(code as CardCode)?.abilities?.[action.abilityIndex] : undefined;
      const parts: string[] = [];
      if (ability?.cost.clicks) parts.push(`${ability.cost.clicks} [click]`);
      if (ability?.cost.credits) parts.push(`${ability.cost.credits}c`);
      if (ability?.cost.trashSelf) parts.push("trash this");
      return `Use ${title}${parts.length ? ` (${parts.join(", ")})` : ""}`;
    }
    case "click-advance":
      return `Advance ${titleOf(view, action.cardId)}`;
    case "click-trash-resource":
      return `Trash ${titleOf(view, action.targetId)} (tag response)`;
    case "click-remove-tag":
      return "Remove 1 tag";
    case "click-purge":
      return "Purge virus counters";
    case "play":
      return `Play ${titleOf(view, action.cardId)}`;
    case "rez":
      return `Rez ${titleOf(view, action.cardId)}`;
    case "score":
      return `Score ${titleOf(view, action.cardId)}`;
    case "run":
      return `Run on ${serverLabel(action.serverId)}`;
    case "no-rez":
      return "Do not rez";
    case "break-subroutines": {
      const title = titleOf(view, action.breakerId);
      const code = view.cards[action.breakerId]?.code;
      const ability = code ? getCardScript(code as CardCode)?.breakAbilities?.[action.abilityIndex] : undefined;
      const subs = ability ? `up to ${ability.maxSubs} sub${ability.maxSubs === 1 ? "" : "s"}` : "subroutines";
      const cost = ability ? costLabel(ability.cost) : "";
      return `Break ${subs} with ${title} (${cost})`;
    }
    case "pump-strength": {
      const title = titleOf(view, action.breakerId);
      const code = view.cards[action.breakerId]?.code;
      const ability = code ? getCardScript(code as CardCode)?.pumpAbilities?.[action.abilityIndex] : undefined;
      const boost = ability ? ability.strengthBoost : 0;
      const cost = ability ? costLabel(ability.cost) : "";
      return `${title}: ${boost >= 0 ? "+" : ""}${boost} strength (${cost})`;
    }
    case "continue-encounter":
      return "Continue (resolve unbroken subroutines)";
    case "jack-out":
      return "Jack out";
    case "continue-movement":
      return "Continue to the server";
    case "resolve-prompt": {
      if (action.optionId === "trash") return "Pay to trash";
      if (action.optionId === "skip") return "Do not trash";
      if (action.optionId === null) return "Decline";
      const card = view.cards[action.optionId as InstanceId];
      if (card?.code) return `Discard ${getCard(card.code as CardCode).title}`;
      // "effect-choice" / "effect-choice-subroutine" prompts (e.g. Tread
      // Lightly's "which server to run") carry a human-readable `label` per
      // option straight from the card script — `legalActions` drops it when
      // building the Action (it only keeps `optionId`), so recover it here
      // from the untouched prompt on the view instead of falling back to a
      // generic "Choose" for every option.
      const prompt = view.pendingPrompt;
      if (prompt && (prompt.kind === "effect-choice" || prompt.kind === "effect-choice-subroutine")) {
        const option = (prompt.options as { id: string; label: string }[]).find((o) => o.id === action.optionId);
        if (option) {
          const runMatch = /^Run (.+)$/.exec(option.label);
          if (runMatch && runMatch[1]! in view.corp.servers) return `Run on ${serverLabel(runMatch[1] as ServerId)}`;
          return option.label;
        }
      }
      return "Choose";
    }
  }
}

function sideLabel(side: unknown): string {
  return side === "corp" ? "Corp" : side === "runner" ? "Runner" : String(side);
}

function cardTitleForEvent(view: PlayerView, id: unknown): string | null {
  if (typeof id !== "string") return null;
  const card = view.cards[id as InstanceId];
  if (!card) return null;
  return card.code ? getCard(card.code as CardCode).title : "a facedown card";
}

/** Every card instance one GameEvent is "about" — for highlighting whatever just changed, not just describing it in the log. */
export function eventCardIds(event: GameEvent): InstanceId[] {
  const single = event.cardId ?? event.targetId ?? event.iceId ?? event.breakerId;
  const ids = [single, ...(Array.isArray(event.cardIds) ? event.cardIds : [])];
  return ids.filter((id): id is InstanceId => typeof id === "string");
}

/**
 * Human-readable log line for one GameEvent. GameEvent is intentionally a
 * loose `{ kind: string; [key: string]: unknown }` bag (spec §7.2's effect
 * vocabulary emits dozens of kinds) — rather than a bespoke template per
 * kind, this renders the kind as words plus whichever of its own fields are
 * useful, which stays correct as new event kinds are added by card scripts.
 */
export function describeEvent(view: PlayerView, event: GameEvent): string {
  const words = event.kind.replace(/-/g, " ");
  const bits: string[] = [];
  if (typeof event.side === "string") bits.push(sideLabel(event.side));
  if (typeof event.by === "string") bits.push(`by ${sideLabel(event.by)}`);
  const cardId = event.cardId ?? event.targetId ?? event.iceId ?? event.breakerId;
  const title = cardTitleForEvent(view, cardId);
  if (title) bits.push(title);
  if (typeof event.amount === "number") bits.push(`x${event.amount}`);
  if (typeof event.serverId === "string") bits.push(`on ${serverLabel(event.serverId as ServerId)}`);
  if (typeof event.agendaPoints === "number") bits.push(`(${event.agendaPoints} agenda point${event.agendaPoints === 1 ? "" : "s"})`);
  if (typeof event.index === "number" && event.kind === "subroutine-resolved") bits.push(`sub #${event.index + 1}`);
  return bits.length > 0 ? `${words} — ${bits.join(" ")}` : words;
}
