import { getCard, type CardCode, type CardDef } from "@netrunner/data";
import type { Action, InstanceId, PlayerView, RunPhase, ServerId, Side } from "@netrunner/engine";
import type { GlossaryId } from "./glossary";
import { serverLabel } from "./labels";

/**
 * What the table's controls and places do, for their tooltips: the basic
 * actions and End Turn, a card's actions in its menu, the run's controls and
 * steps, and the piles and servers. Each names the glossary entry ? opens.
 * Costs match `packages/engine/src/actions/misc.ts`.
 */
export interface ControlTip {
  text: string;
  learnMore: GlossaryId;
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

function defOf(view: PlayerView, id: InstanceId): CardDef | null {
  const code = view.cards[id]?.code;
  return code ? getCard(code as CardCode) : null;
}

type ServerKind = "hq" | "rd" | "archives" | "remote";

function serverKind(serverId: ServerId): ServerKind {
  return serverId === "hq" || serverId === "rd" || serverId === "archives" ? serverId : "remote";
}

/** What a successful run on each kind of server accesses. */
const ACCESSES: Record<ServerKind, string> = {
  hq: "1 random card from the Corp's hand",
  rd: "the top card of R&D",
  archives: "every card in Archives",
  remote: "every card in its root",
};

function installTip(def: CardDef | null): ControlTip {
  switch (def?.typeCode) {
    case "ice":
      return {
        text: "Install this ice face down in front of a server, for a click. It costs 1 credit for each piece of ice already protecting that server. Rez it when the Runner approaches it.",
        learnMore: "ice",
      };
    case "agenda":
      return { text: "Install this agenda face down in a remote server, for a click. Advance it there until you can score it.", learnMore: "agenda" };
    case "asset":
      return { text: "Install this asset face down in a remote server, for a click. Rez it when you want its ability.", learnMore: "asset" };
    case "upgrade":
      return { text: "Install this upgrade face down in the root of a server, for a click. Rez it when you want its ability.", learnMore: "upgrade" };
    case "program":
      return { text: "Install this program in your rig, paying a click and its install cost. It uses memory units while installed.", learnMore: "program" };
    case "hardware":
      return { text: "Install this hardware in your rig, paying a click and its install cost.", learnMore: "hardware" };
    case "resource":
      return {
        text: "Install this resource in your rig, paying a click and its install cost. While you're tagged, the Corp can trash resources.",
        learnMore: "resource",
      };
    default:
      return { text: "Put this card into play, for a click.", learnMore: "install" };
  }
}

/** A legal action's tip, or null for one that isn't a control on the table (a prompt's choice). */
export function actionTip(view: PlayerView, action: Action): ControlTip | null {
  switch (action.type) {
    case "click-credit":
      return { text: "Spend a click to gain 1 credit.", learnMore: "credits" };
    case "click-draw":
      return view.viewer === "corp"
        ? { text: "Spend a click to draw the top card of R&D into HQ. Having to draw from an empty R&D loses the game.", learnMore: "rd" }
        : { text: "Spend a click to draw the top card of your stack into your grip.", learnMore: "stack" };
    case "click-install":
      return installTip(defOf(view, action.cardId));
    case "use-ability":
      return { text: "Use this card's ability: pay the cost written before the colon to get the effect after it.", learnMore: "ability" };
    case "click-advance":
      return {
        text: "Spend a click and 1 credit to put an advancement counter on this card. An agenda with as many counters as its advancement requirement can be scored.",
        learnMore: "advance",
      };
    case "click-trash-resource":
      return { text: "The Runner is tagged: spend a click and 2 credits to trash this resource.", learnMore: "tags" };
    case "click-remove-tag":
      return { text: "Spend a click and 2 credits to remove a tag. With none left, the Corp can't trash your resources for being tagged.", learnMore: "tags" };
    case "click-purge":
      return { text: "Spend all three clicks to remove every virus counter in play.", learnMore: "purge" };
    case "play":
      return defOf(view, action.cardId)?.typeCode === "operation"
        ? { text: "Play this operation, paying a click and its cost. It takes effect, then goes to Archives.", learnMore: "operation" }
        : { text: "Play this event, paying a click and its cost. It takes effect, then goes to your heap.", learnMore: "event" };
    case "rez":
      return { text: "Pay the rez cost to turn this card face up, so its abilities and subroutines work.", learnMore: "rez" };
    case "score":
      return { text: "This agenda has enough advancement counters: score it, and its agenda points count toward 7.", learnMore: "score" };
    case "run":
      return {
        text: `Spend a click to make a run on ${serverLabel(action.serverId)}. Get past its ice, and you access ${ACCESSES[serverKind(action.serverId)]}.`,
        learnMore: "run",
      };
    case "no-rez":
      return view.run?.phase === "approach-server"
        ? { text: "Rez nothing more. The Runner reaches the server, and the run succeeds.", learnMore: "approach" }
        : { text: "Leave this ice unrezzed. The Runner passes it without an encounter.", learnMore: "approach" };
    case "pass":
      return { text: "Finish your turn without scoring.", learnMore: "score" };
    case "break-subroutines":
      return { text: "Pay to break subroutines on this ice. Broken subroutines don't fire this encounter.", learnMore: "break" };
    case "pump-strength":
      return {
        text: "Pay to raise this breaker's strength for the rest of the encounter. It needs at least the ice's strength to break its subroutines.",
        learnMore: "boost",
      };
    case "continue-encounter":
      return { text: "Stop breaking. Every subroutine you haven't broken fires now, in order.", learnMore: "subroutine" };
    case "jack-out":
      return { text: "End the run now. It counts as unsuccessful, so you access nothing.", learnMore: "jack-out" };
    case "continue-movement":
      return view.run && view.run.approachIndex > 0
        ? { text: "Move past this ice to the next piece.", learnMore: "movement" }
        : { text: "Move on to the server. If nothing stops the run there, it succeeds and you access cards.", learnMore: "movement" };
    case "resolve-prompt":
      return null;
  }
}

export function endTurnTip(clicksLeft: number): ControlTip {
  const clicks = clicksLeft > 0 ? `: the ${plural(clicksLeft, "click")} you have left become ${plural(clicksLeft, "credit")}` : "";
  return {
    text: `End your turn${clicks}. Then, holding more cards than your maximum hand size, you discard down to it.`,
    learnMore: "hand-size",
  };
}

const RUN_STEPS: Partial<Record<RunPhase, { text: string; learnMore: GlossaryId }>> = {
  "approach-ice": { text: "Approaching ice: the Corp can rez it now. Rezzed ice is encountered, and unrezzed ice is passed.", learnMore: "approach" },
  "encounter-ice": { text: "Encountering ice: its subroutines fire unless the Runner breaks them.", learnMore: "encounter" },
  movement: { text: "Moving on: past that ice, toward the server. The Runner can jack out here.", learnMore: "movement" },
  "approach-server": { text: "Approaching the server: the Corp's last chance to rez cards in it.", learnMore: "approach" },
  success: { text: "Breach: the run succeeded, and the Runner accesses cards.", learnMore: "breach" },
};

/** The run's current step, for the step strip at the top of the run panel. */
export function runStepTip(view: PlayerView): ControlTip | null {
  const step = view.run ? RUN_STEPS[view.run.phase] : undefined;
  if (!step) return null;
  return {
    text: `${step.text} A run approaches each piece of ice from the outside in, encounters the rezzed ones, moves on, and breaches the server.`,
    learnMore: step.learnMore,
  };
}

export function subroutinesTip(iceStrength: number | null): ControlTip {
  const strength = iceStrength === null ? "" : ` This ice's strength is ${iceStrength}: an icebreaker needs at least that much to break them.`;
  return { text: `Each subroutine fires at the end of the encounter unless it's broken.${strength}`, learnMore: "subroutine" };
}

export function breakerStrengthTip(title: string, strength: number, iceStrength: number): ControlTip {
  const both = `${title}'s strength is ${strength}, and this ice's is ${iceStrength}`;
  return strength >= iceStrength
    ? { text: `${both}: strong enough to break its subroutines.`, learnMore: "strength" }
    : { text: `${both}. Boost it by ${iceStrength - strength} before it can break anything.`, learnMore: "strength" };
}

export type TablePile = "stack" | "heap" | "hq" | "rd" | "archives";

export function pileTip(view: PlayerView, pile: TablePile): ControlTip {
  const whose = (side: Side, name: string) => (view.viewer === side ? "Your" : `The ${name}'s`);
  switch (pile) {
    case "stack": {
      const draw = view.viewer === "runner" ? " Drawing its top card costs a click." : "";
      return { text: `${whose("runner", "Runner")} deck, with ${plural(view.runner.stack.length, "card")}.${draw}`, learnMore: "stack" };
    }
    case "heap": {
      const count = view.runner.heap.length;
      return {
        text: `${whose("runner", "Runner")} discard pile, with ${plural(count, "card")}.${count > 0 ? " Click it to look through them." : ""}`,
        learnMore: "heap",
      };
    }
    case "hq":
      return {
        text: `${whose("corp", "Corp")} hand, with ${plural(view.corp.hq.length, "card")}. It's also a server: a successful run on HQ accesses 1 random card from it.`,
        learnMore: "hq",
      };
    case "rd": {
      const draw = view.viewer === "corp" ? " Drawing its top card costs a click." : "";
      return {
        text: `${whose("corp", "Corp")} deck, with ${plural(view.corp.rd.length, "card")}. It's also a server: a successful run on R&D accesses the top card.${draw}`,
        learnMore: "rd",
      };
    }
    case "archives": {
      const faceDown = view.corp.archivesFaceDown.length;
      const count = view.corp.archivesFaceUp.length + faceDown;
      const hidden = faceDown > 0 ? ` (${faceDown} face down)` : "";
      const look = count > 0 ? " Click it to look through them." : "";
      return {
        text: `${whose("corp", "Corp")} discard pile, with ${plural(count, "card")}${hidden}. It's also a server: a successful run on Archives accesses every card in it.${look}`,
        learnMore: "archives",
      };
    }
  }
}

/** A server's name on the table. */
export function serverTip(view: PlayerView, serverId: ServerId): ControlTip {
  const ice = view.corp.servers[serverId]?.ice.length ?? 0;
  const protection = ice === 0 ? "No ice protects it" : `${plural(ice, "piece")} of ice protect${ice === 1 ? "s" : ""} it`;
  const run = `${protection}, and a successful run on it accesses ${ACCESSES[serverKind(serverId)]}.`;
  switch (serverKind(serverId)) {
    case "hq":
      return { text: `HQ: the Corp's hand, and a central server. ${run}`, learnMore: "hq" };
    case "rd":
      return { text: `R&D: the Corp's deck, and a central server. ${run}`, learnMore: "rd" };
    case "archives":
      return { text: `Archives: the Corp's discard pile, and a central server. ${run}`, learnMore: "archives" };
    case "remote":
      return {
        text: `${serverLabel(serverId)}: a remote server, holding at most one agenda or asset plus any upgrades. ${run}`,
        learnMore: "remote-server",
      };
  }
}

/** The opponent's hand, peeking in at the top of the table. */
export function handPeekTip(view: PlayerView, side: Side): ControlTip {
  return side === "corp"
    ? {
        text: `The Corp's hand (HQ), with ${plural(view.corp.hq.length, "card")} you can't see. A successful run on HQ accesses 1 of them at random.`,
        learnMore: "hq",
      }
    : {
        text: `The Runner's hand (their grip), with ${plural(view.runner.grip.length, "card")} you can't see. Net and meat damage trash cards from it at random.`,
        learnMore: "grip",
      };
}
