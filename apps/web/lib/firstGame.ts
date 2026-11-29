import { getCard, type CardCode } from "@netrunner/data";
import { AGENDA_POINTS_TO_WIN, type PlayerView, type Side } from "@netrunner/engine";
import { BASE_CLICKS, type GlossaryId } from "./glossary";

/**
 * Help for someone playing their first game: the "How to play" page
 * (`HOW_TO_PLAY`, shown by `HowToPlay`) and the hints that come up during a
 * game (`currentHint`, shown by `FirstGameHint`). Plain words for someone who
 * has never played Netrunner; each part links to the glossary terms it
 * touches (`lib/glossary.ts`) for more. Kept short on purpose: a new player
 * should be playing within a minute.
 */

/** Which illustration a step of How to play shows beside its text (`HowToPlayExample`). */
export type ExampleId = "goal" | "turn" | "corp" | "runner" | "app";

export interface HelpSection {
  heading: string;
  text: string;
  /** Glossary entries to read more in, linked under the text. */
  terms: readonly GlossaryId[];
  example: ExampleId;
  /** The illustration's captions, one per frame, played in a loop. */
  frames: readonly string[];
}

/** How long each frame of a How to play example stays up before the next. */
export const EXAMPLE_FRAME_MS = 2200;

/** The starter-deck cards the examples show, so the numbers in the captions are theirs. */
export const EXAMPLE_CARDS = {
  agenda: "30067" as CardCode, // Offworld Office
  ice: "30072" as CardCode, // Palisade
  breaker: "30006" as CardCode, // Cleaver
  event: "30030" as CardCode, // Sure Gamble
  runner: "30076" as CardCode, // The Catalyst
  corp: "30077" as CardCode, // The Syndicate
};

const agenda = getCard(EXAMPLE_CARDS.agenda);
const ice = getCard(EXAMPLE_CARDS.ice);
const breaker = getCard(EXAMPLE_CARDS.breaker);
const event = getCard(EXAMPLE_CARDS.event);
const agendaPoints = agenda.typeCode === "agenda" ? agenda.agendaPoints : 0;
/** Counters Offworld Office needs before it can be scored. */
export const EXAMPLE_ADVANCEMENTS = agenda.typeCode === "agenda" ? agenda.advancementCost : 0;
/** A card's printed play or install cost (0 for cards without one). */
export function printedCost(code: CardCode): number {
  const def = getCard(code);
  return "cost" in def && typeof def.cost === "number" ? def.cost : 0;
}
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export const HOW_TO_PLAY: readonly HelpSection[] = [
  {
    heading: "The goal",
    text: `The Corp is a megacorporation and the Runner is a hacker breaking into its servers. The first to ${AGENDA_POINTS_TO_WIN} agenda points wins: the Corp gets them by scoring agendas, the Runner by stealing them.`,
    terms: ["agenda-points", "agenda", "winning"],
    example: "goal",
    frames: [
      `The Corp scores ${agenda.title}: ${plural(agendaPoints, "point")}`,
      `The Runner steals one: ${plural(agendaPoints, "point")}`,
      `First to ${AGENDA_POINTS_TO_WIN} points wins`,
    ],
  },
  {
    heading: "A turn",
    text: `Players take turns. The Corp gets ${BASE_CLICKS.corp} clicks a turn and the Runner ${BASE_CLICKS.runner}. Each action costs a click: draw a card, take a credit, install a card or play one. Most cards also cost credits, the game's money.`,
    terms: ["clicks", "credits", "install"],
    example: "turn",
    frames: [
      `The Runner starts with ${BASE_CLICKS.runner} clicks`,
      "Click: take 1 credit",
      `Click and ${printedCost(EXAMPLE_CARDS.breaker)} credits: install ${breaker.title}`,
      "Click: draw a card",
      "Click: run on a server",
      "Out of clicks: the Corp's turn",
    ],
  },
  {
    heading: "Playing the Corp",
    text: "Your cards go on the table face down, in servers: HQ is your hand, R&D your deck, Archives your discard pile, and you make remote servers for agendas. Put ice in front of servers to stop the Runner. Advance an agenda until it has enough counters, then score it.",
    terms: ["central-servers", "remote-server", "ice", "rez", "advance", "score"],
    example: "corp",
    frames: [
      "Install an agenda face down in a new remote server",
      "Install ice in front of it",
      ...Array.from({ length: EXAMPLE_ADVANCEMENTS }, (_, i) => `Advance it: ${i + 1} of ${EXAMPLE_ADVANCEMENTS} counters`),
      `Score ${agenda.title}: ${plural(agendaPoints, "point")}`,
    ],
  },
  {
    heading: "Playing the Runner",
    text: "Install programs, hardware and resources, then spend a click to run on a Corp server. Ice blocks the way: your icebreakers pay credits to break its subroutines. Get through and you access cards there. Accessing an agenda steals it.",
    terms: ["run", "icebreaker", "subroutine", "access", "steal"],
    example: "runner",
    frames: [
      "Run on HQ, the Corp's hand",
      `${ice.title} blocks the way: “End the run”`,
      `${breaker.title} pays 1 credit to break it`,
      "Through: access a card from HQ",
      `It's ${agenda.title}: stolen, ${plural(agendaPoints, "point")}`,
    ],
  },
  {
    heading: "Using this app",
    text: "Click a card to see what you can do with it; cards that can do something glow. The buttons at the bottom right are your basic actions and End turn. Hover a card to read it large, and a number to see what it means. ? opens the glossary, and the ⚙ menu can rewind your turn.",
    terms: ["ability"],
    example: "app",
    frames: [
      "Glowing cards can do something now",
      `Click ${event.title} to see what it can do`,
      `Play it: a click and ${printedCost(EXAMPLE_CARDS.event)} credits`,
    ],
  },
];

export type HintId = "runner-turn" | "runner-run" | "corp-turn" | "corp-defend" | "corp-agenda";

export interface Hint {
  id: HintId;
  title: string;
  text: string;
  terms: readonly GlossaryId[];
}

const HINTS: Record<HintId, Omit<Hint, "id">> = {
  "runner-turn": {
    title: "Your turn",
    text: `Each turn you get ${BASE_CLICKS.runner} clicks. A good start: install a card from your hand, then run on one of the Corp's servers to look for agendas. Run R&D or HQ early, before they're well protected.`,
    terms: ["clicks", "install", "run"],
  },
  "runner-run": {
    title: "You're on a run",
    text: "Ice stops you unless your icebreakers break its subroutines. Get past all of it and you access a card. If it's an agenda, you steal it and its points are yours. You can jack out to give up the run.",
    terms: ["ice", "icebreaker", "access", "jack-out"],
  },
  "corp-turn": {
    title: "Your turn",
    text: `Each turn you get ${BASE_CLICKS.corp} clicks, and draw a card for free. A good start: install ice to protect HQ or R&D, then install an agenda in a new remote server, behind ice, and advance it until you can score it.`,
    terms: ["clicks", "ice", "remote-server", "advance"],
  },
  "corp-agenda": {
    title: "Your agenda",
    text: "An installed agenda can be stolen if the Runner gets to it. Advance it each turn until it's scored, and keep ice in front of its server.",
    terms: ["advance", "score", "steal"],
  },
  "corp-defend": {
    title: "The Runner is attacking",
    text: "When they reach a piece of your ice that's still face down, you can rez it by paying its cost, and then its subroutines fire. Ice you don't rez lets them past.",
    terms: ["rez", "subroutine", "approach"],
  },
};

/** Every hint, in the order they're checked: the agenda hint before the Corp's turn hint, so installing one brings it up straight away. */
export const HINT_IDS: readonly HintId[] = ["runner-run", "corp-defend", "runner-turn", "corp-agenda", "corp-turn"];

export function hint(id: HintId): Hint {
  return { id, ...HINTS[id] };
}

/** Whether the Corp has an agenda installed (only the Corp can see that). */
function corpHasInstalledAgenda(view: PlayerView): boolean {
  return Object.values(view.corp.servers).some(
    (server) =>
      server.kind === "remote" &&
      server.root.some((id) => {
        const code = view.cards[id]?.code;
        return code != null && getCard(code).typeCode === "agenda";
      })
  );
}

function applies(id: HintId, view: PlayerView, side: Side, yourMove: boolean): boolean {
  const prompt = view.pendingPrompt;
  const yourTurn = view.turn.activePlayer === side;
  const calm = view.run === null && prompt === null && yourTurn && yourMove;
  switch (id) {
    case "runner-run":
      return side === "runner" && view.run !== null;
    case "corp-defend":
      return side === "corp" && view.run !== null;
    case "runner-turn":
      return side === "runner" && calm;
    case "corp-turn":
      return side === "corp" && calm;
    case "corp-agenda":
      return side === "corp" && calm && corpHasInstalledAgenda(view);
  }
}

/**
 * The hint to show now, if any: the first that fits the moment and hasn't
 * been dismissed. `yourMove` is whether the next decision is yours. None
 * while a prompt is up (the mulligan included), since prompts explain
 * themselves and cover the table; a run's hints are the exception.
 */
export function currentHint(view: PlayerView, side: Side, yourMove: boolean, dismissed: ReadonlySet<string>): Hint | null {
  if (view.winner !== null) return null;
  const id = HINT_IDS.find((candidate) => !dismissed.has(candidate) && applies(candidate, view, side, yourMove));
  return id ? hint(id) : null;
}
