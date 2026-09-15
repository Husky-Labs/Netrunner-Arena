import { getCard, type CardCode } from "@netrunner/data";
import { CORP_CLICKS_PER_TURN, RUNNER_CLICKS_PER_TURN, type InstanceId, type PlayerView, type Side } from "@netrunner/engine";

/**
 * Plain-English explanations of the game's terms: the glossary drawer's
 * entries (`GLOSSARY`), and the tooltips on the table, which lead with the
 * current numbers and are worded for whoever is looking ("You have 2 tags"
 * on your own readout, "The Runner has 2 tags" on the opponent's). Wording
 * follows the current rules (core damage, not brain damage); costs match
 * `packages/engine/src/actions/misc.ts`.
 */

export const BASE_CLICKS: Record<Side, number> = { corp: CORP_CLICKS_PER_TURN, runner: RUNNER_CLICKS_PER_TURN };
export const AGENDA_POINTS_TO_WIN = 7;

export const GLOSSARY_GROUPS = ["Stats and winning", "Card types", "Subtypes", "Keywords and symbols", "Runs", "Places"] as const;
export type GlossaryGroup = (typeof GLOSSARY_GROUPS)[number];

export interface GlossaryEntry {
  id: string;
  name: string;
  group: GlossaryGroup;
  /** A card-text symbol shown beside the name, written as in card text ("[click]"). */
  symbol?: string;
  /** Other words the search finds it by. */
  aliases?: readonly string[];
  /** May use card-text symbols (`[click]`, `2[credit]`…), drawn by `CardText`. */
  text: string;
}

export const GLOSSARY = [
  // Stats and winning
  {
    id: "credits",
    name: "Credits",
    group: "Stats and winning",
    aliases: ["c", "money", "credit"],
    text: "The game's money. Each player starts with 5. The Runner spends credits to install and play cards, use icebreakers and trash cards they access; the Corp spends them to rez cards, play operations, advance cards and install ice. Either player can spend [click] to gain 1[credit].",
  },
  {
    id: "clicks",
    name: "Clicks",
    group: "Stats and winning",
    symbol: "[click]",
    aliases: ["click", "actions", "basic actions"],
    text: "Actions. The Corp gets 3 clicks at the start of each turn and the Runner 4. Every basic action (draw a card, gain 1[credit], install a card, play an operation or event, advance a card, make a run, remove a tag) costs [click], and some cards cost more. The Corp also draws 1 card for free at the start of each turn.",
  },
  {
    id: "agenda-points",
    name: "Agenda points",
    group: "Stats and winning",
    aliases: ["points", "agenda"],
    text: "What agendas are worth. The Corp gets them by scoring agendas, and the Runner by stealing them. The first player to 7 agenda points wins.",
  },
  {
    id: "winning",
    name: "Winning",
    group: "Stats and winning",
    aliases: ["win", "lose", "flatline", "decked out"],
    text: "Reaching 7 agenda points wins. The Corp also wins if the Runner is flatlined: dealt more damage than there are cards in their grip. The Runner also wins if the Corp has to draw from an empty R&D.",
  },
  {
    id: "memory-units",
    name: "Memory units (MU)",
    group: "Stats and winning",
    symbol: "[mu]",
    aliases: ["mu", "memory"],
    text: "The Runner's room for programs: 4 to start, and some hardware adds more. Each installed program uses the MU printed on it. To install a program without enough free MU, the Runner trashes installed programs to make room.",
  },
  {
    id: "tags",
    name: "Tags",
    group: "Stats and winning",
    aliases: ["tag", "tagged", "remove tag"],
    text: "A sign the Corp has found the Runner. While the Runner has at least one tag, the Corp can spend [click] and 2[credit] to trash one of the Runner's installed resources, and some Corp cards get stronger. The Runner can spend [click] and 2[credit] to remove a tag.",
  },
  {
    id: "link",
    name: "Link",
    group: "Stats and winning",
    symbol: "[link]",
    text: "Adds to the Runner's strength in a trace. The Runner's identity sets their starting link, and some cards add more.",
  },
  {
    id: "bad-publicity",
    name: "Bad publicity",
    group: "Stats and winning",
    aliases: ["bad pub"],
    text: "A mark against the Corp. At the start of each run, the Runner gets 1 credit for each bad publicity, to spend only during that run.",
  },
  {
    id: "run-credits",
    name: "Credits for this run",
    group: "Stats and winning",
    aliases: ["temporary credits", "this run"],
    text: "Credits a card gives for the current run only, such as Overclock's. They're spent before your own credits, and any left over are lost when the run ends.",
  },
  {
    id: "hand-size",
    name: "Maximum hand size",
    group: "Stats and winning",
    aliases: ["discard", "hand"],
    text: "At the end of their turn, a player with more cards in hand than their maximum hand size (5 to start) discards down to it. Core damage lowers the Runner's.",
  },

  // Card types
  {
    id: "identity",
    name: "Identity",
    group: "Card types",
    text: "Your side's character, with an ability that's always on. It starts the game in play and can't be trashed. A Runner's identity also sets their starting link.",
  },
  {
    id: "agenda",
    name: "Agenda",
    group: "Card types",
    aliases: ["agendas", "advancement requirement"],
    text: "A Corp card worth agenda points. The Corp installs it face down in a remote server and advances it until it has as many advancement counters as its advancement requirement, then scores it. If the Runner accesses it first, they steal it.",
  },
  {
    id: "asset",
    name: "Asset",
    group: "Card types",
    text: "A Corp card installed face down in a remote server. The Corp rezzes it to use its ability. The Runner can trash one they access by paying its trash cost.",
  },
  {
    id: "upgrade",
    name: "Upgrade",
    group: "Card types",
    text: "A Corp card installed in the root of any server, central or remote, usually to help defend it. It's rezzed, and can be trashed, like an asset.",
  },
  {
    id: "ice",
    name: "Ice",
    group: "Card types",
    text: "A Corp card installed face down in front of a server to protect it. The Runner meets ice from the outside in. The Corp can rez a piece of ice when the Runner approaches it, and its subroutines fire unless the Runner breaks them. Installing ice costs 1[credit] for each piece already protecting that server.",
  },
  {
    id: "operation",
    name: "Operation",
    group: "Card types",
    text: "A one-time Corp effect. Spend [click] and its cost to play it; then it goes to Archives.",
  },
  {
    id: "event",
    name: "Event",
    group: "Card types",
    text: "A one-time Runner effect. Spend [click] and its cost to play it; then it goes to the heap.",
  },
  {
    id: "hardware",
    name: "Hardware",
    group: "Card types",
    text: "A Runner card installed in the rig for [click] and its cost.",
  },
  {
    id: "program",
    name: "Program",
    group: "Card types",
    text: "A Runner card installed in the rig for [click] and its cost. Each one uses memory units. Icebreakers are programs.",
  },
  {
    id: "resource",
    name: "Resource",
    group: "Card types",
    text: "A Runner card installed in the rig for [click] and its cost. While the Runner is tagged, the Corp can trash resources.",
  },

  // Subtypes
  {
    id: "icebreaker",
    name: "Icebreaker",
    group: "Subtypes",
    aliases: ["breaker"],
    text: "A program that breaks subroutines on ice. Its type says which ice: Fracters break Barriers, Decoders break Code Gates, Killers break Sentries, and AI breakers can break any ice.",
  },
  { id: "barrier", name: "Barrier", group: "Subtypes", text: "A type of ice. Fracters break it." },
  { id: "code-gate", name: "Code Gate", group: "Subtypes", text: "A type of ice. Decoders break it." },
  { id: "sentry", name: "Sentry", group: "Subtypes", text: "A type of ice. Killers break it." },
  { id: "fracter", name: "Fracter", group: "Subtypes", text: "An icebreaker that breaks subroutines on Barriers." },
  { id: "decoder", name: "Decoder", group: "Subtypes", text: "An icebreaker that breaks subroutines on Code Gates." },
  { id: "killer", name: "Killer", group: "Subtypes", text: "An icebreaker that breaks subroutines on Sentries." },
  { id: "ai", name: "AI", group: "Subtypes", text: "An icebreaker that can break subroutines on any type of ice." },
  {
    id: "virus",
    name: "Virus",
    group: "Subtypes",
    text: "A program that uses virus counters. The Corp can purge to remove every virus counter.",
  },
  {
    id: "trojan",
    name: "Trojan",
    group: "Subtypes",
    text: "A program installed on a piece of ice, which hosts it. It's trashed if that ice leaves play.",
  },
  { id: "console", name: "Console", group: "Subtypes", text: "Hardware. The Runner can have only one console installed." },
  { id: "run-event", name: "Run (event)", group: "Subtypes", text: "An event that makes a run when played." },
  {
    id: "other-subtypes",
    name: "Other subtypes",
    group: "Subtypes",
    aliases: [
      "Megacorp",
      "G-mod",
      "Natural",
      "Cyborg",
      "Bioroid",
      "AP",
      "Destroyer",
      "Security",
      "Gray Ops",
      "Transaction",
      "Job",
      "Ambush",
      "Expansion",
      "Research",
      "Connection",
      "Genetics",
      "Advertisement",
      "Virtual",
      "Chip",
      "Character",
      "Hostile",
    ],
    text: "Most subtypes, such as Megacorp, Bioroid, Transaction or Gray Ops, have no rules of their own. They matter only when a card mentions them.",
  },

  // Keywords and symbols
  {
    id: "install",
    name: "Install",
    group: "Keywords and symbols",
    aliases: ["installed"],
    text: "Put a card into play. Corp cards go face down: ice in front of a server, other cards in its root. Runner cards go face up in the rig. Installing costs [click], plus the card's cost for Runner cards, or the ice install cost for Corp ice.",
  },
  {
    id: "rez",
    name: "Rez",
    group: "Keywords and symbols",
    aliases: ["rezzed", "unrezzed", "derez", "rez cost"],
    text: "Turn an installed Corp card face up by paying its rez cost, so its abilities work. The Corp can rez ice when the Runner approaches it, and assets and upgrades at most other times. Derezzing turns a card face down again, with no refund.",
  },
  {
    id: "advance",
    name: "Advance",
    group: "Keywords and symbols",
    aliases: ["advancement", "advancement counter"],
    text: "Spend [click] and 1[credit] to put an advancement counter on an installed agenda, or on a card that says it can be advanced.",
  },
  {
    id: "score",
    name: "Score",
    group: "Keywords and symbols",
    aliases: ["scored"],
    text: "When an installed agenda has at least as many advancement counters as its advancement requirement, the Corp can score it outside a run. It moves to the Corp's score area and its points count.",
  },
  {
    id: "steal",
    name: "Steal",
    group: "Keywords and symbols",
    aliases: ["stolen"],
    text: "When the Runner accesses an agenda, they steal it: it moves to their score area and its points count for them.",
  },
  {
    id: "access",
    name: "Access",
    group: "Keywords and symbols",
    aliases: ["accessed"],
    text: "What a successful run gets the Runner: a look at cards in the server. In HQ, 1 random card; in R&D, the top card; in Archives, every card; in a remote server, every card in its root. Accessed agendas are stolen, and other cards can be trashed by paying their trash cost.",
  },
  {
    id: "trash",
    name: "Trash",
    group: "Keywords and symbols",
    symbol: "[trash]",
    aliases: ["trashed", "trash cost"],
    text: "Send a card to its owner's discard pile: Archives for the Corp, the heap for the Runner. A trash cost is what the Runner pays to trash a card they access. [trash] in a cost means trashing the card itself is part of the cost.",
  },
  {
    id: "counters",
    name: "Counters",
    group: "Keywords and symbols",
    aliases: ["tokens", "power counter", "agenda counter", "virus counter"],
    text: "Tokens on cards that abilities use: advancement counters for scoring, agenda and power counters for card abilities, virus counters that a purge removes, and credits kept on a card.",
  },
  {
    id: "recurring-credits",
    name: "Recurring credits",
    group: "Keywords and symbols",
    symbol: "[recurring-credit]",
    text: "Credits a card refills at the start of each of your turns. They can be spent only on what the card says.",
  },
  {
    id: "purge",
    name: "Purge",
    group: "Keywords and symbols",
    text: "The Corp spends [click][click][click] to remove every virus counter in play.",
  },
  {
    id: "host",
    name: "Host",
    group: "Keywords and symbols",
    aliases: ["hosted"],
    text: "A card installed on another card, like a Trojan on ice. A hosted card is trashed if its host leaves play.",
  },
  {
    id: "place",
    name: "Place",
    group: "Keywords and symbols",
    text: "Put counters or credits on a card. Placing isn't advancing, and placed credits aren't gained.",
  },
  {
    id: "net-damage",
    name: "Net damage",
    group: "Keywords and symbols",
    aliases: ["damage"],
    text: "The Runner trashes that many cards at random from their grip. More damage than they have cards in the grip flatlines them, and they lose.",
  },
  {
    id: "meat-damage",
    name: "Meat damage",
    group: "Keywords and symbols",
    aliases: ["damage"],
    text: "Works like net damage, and can flatline the Runner too.",
  },
  {
    id: "core-damage",
    name: "Core damage",
    group: "Keywords and symbols",
    aliases: ["brain damage", "damage"],
    text: "Works like net damage, and each point also lowers the Runner's maximum hand size by 1 for the rest of the game.",
  },
  {
    id: "trace",
    name: "Trace",
    group: "Keywords and symbols",
    text: "A contest of credits. The trace starts at the strength printed with it, and the Corp may spend credits to raise it; then the Runner may spend credits to raise their link. If the trace is still higher than the Runner's link, it succeeds.",
  },
  {
    id: "expose",
    name: "Expose",
    group: "Keywords and symbols",
    text: "Reveal an installed face-down Corp card to the Runner, without accessing it.",
  },
  {
    id: "bypass",
    name: "Bypass",
    group: "Keywords and symbols",
    text: "Get past a piece of ice without encountering it, so none of its subroutines fire.",
  },
  {
    id: "unique",
    name: "Unique ◆",
    group: "Keywords and symbols",
    text: "Only one copy of a unique card can be installed at a time. Installing another trashes the first.",
  },
  {
    id: "interrupt",
    name: "Interrupt",
    group: "Keywords and symbols",
    symbol: "[interrupt]",
    text: "Marks an ability that happens in the middle of another effect, often to prevent or change it.",
  },
  {
    id: "ability",
    name: "Abilities",
    group: "Keywords and symbols",
    aliases: ["use", "paid ability", "click ability"],
    text: "Many cards have abilities written as a cost, a colon and an effect, like \"[click]: Gain 2[credit].\" Pay the cost to get the effect, whenever the card allows it.",
  },

  // Runs
  {
    id: "run",
    name: "Run",
    group: "Runs",
    aliases: ["runs"],
    text: "The Runner spends [click] to attack a server. They approach each piece of ice from the outermost in, then the server. If the run isn't ended on the way, it's successful and they access cards.",
  },
  {
    id: "approach",
    name: "Approach",
    group: "Runs",
    aliases: ["approach ice", "approach server"],
    text: "Reaching a piece of ice, or the server. On approaching ice the Corp may rez it; rezzed ice is encountered, and unrezzed ice is passed. On approaching the server, the Corp can rez cards in it, and then the run is successful.",
  },
  {
    id: "encounter",
    name: "Encounter",
    group: "Runs",
    text: "Facing a rezzed piece of ice. The Runner can use icebreakers to break its subroutines; any left unbroken then fire, in order.",
  },
  {
    id: "subroutine",
    name: "Subroutine",
    group: "Runs",
    symbol: "[subroutine]",
    aliases: ["subroutines", "sub"],
    text: "An effect on ice, each marked [subroutine]. Every one the Runner doesn't break fires at the end of the encounter.",
  },
  {
    id: "end-the-run",
    name: "End the run",
    group: "Runs",
    aliases: ["etr"],
    text: "A common subroutine: the run stops at once, unsuccessful, and the Runner accesses nothing.",
  },
  {
    id: "strength",
    name: "Strength",
    group: "Runs",
    text: "Ice and icebreakers have a strength. An icebreaker can break subroutines only on ice whose strength is no higher than its own.",
  },
  {
    id: "boost",
    name: "Boost",
    group: "Runs",
    aliases: ["pump"],
    text: "Pay an icebreaker's strength ability to raise its strength, usually for the rest of the encounter.",
  },
  {
    id: "break",
    name: "Break",
    group: "Runs",
    aliases: ["broken"],
    text: "Use an icebreaker's ability to stop a subroutine from firing. The breaker must be the right type for the ice (Fracter for a Barrier, Decoder for a Code Gate, Killer for a Sentry, AI for any), and its strength must be at least the ice's.",
  },
  {
    id: "jack-out",
    name: "Jack out",
    group: "Runs",
    text: "End your run early. It's unsuccessful, so nothing is accessed. You can't jack out while encountering ice.",
  },
  {
    id: "movement",
    name: "Movement",
    group: "Runs",
    aliases: ["pass ice"],
    text: "Between pieces of ice: the Runner moves past the ice they just faced, toward the server, and can jack out.",
  },
  {
    id: "successful-run",
    name: "Successful run",
    group: "Runs",
    aliases: ["unsuccessful"],
    text: "A run that reaches the server without being ended. The Runner accesses cards there, and some cards trigger on it.",
  },
  {
    id: "breach",
    name: "Breach",
    group: "Runs",
    aliases: ["breach server"],
    text: "The last step of a successful run: the Runner breaches the server and accesses cards in it.",
  },

  // Places
  {
    id: "hq",
    name: "HQ",
    group: "Places",
    aliases: ["corp hand", "headquarters"],
    text: "The Corp's hand, and a central server. A successful run on HQ accesses 1 random card from it.",
  },
  {
    id: "rd",
    name: "R&D",
    group: "Places",
    aliases: ["corp deck", "research and development"],
    text: "The Corp's deck, and a central server. A successful run on R&D accesses the top card. If the Corp has to draw from an empty R&D, the Runner wins.",
  },
  {
    id: "archives",
    name: "Archives",
    group: "Places",
    aliases: ["corp discard"],
    text: "The Corp's discard pile, and a central server. Some of its cards can be face down; a successful run turns them all face up and accesses every one.",
  },
  {
    id: "remote-server",
    name: "Remote server",
    group: "Places",
    aliases: ["remote", "server"],
    text: "A server the Corp makes by installing a card in a new one. It holds at most one agenda or asset, plus any upgrades, behind any ice in front of it.",
  },
  {
    id: "central-servers",
    name: "Central servers",
    group: "Places",
    aliases: ["central", "server"],
    text: "HQ, R&D and Archives: servers that are also the Corp's hand, deck and discard pile. Upgrades can go in their roots, and ice in front of them.",
  },
  {
    id: "root",
    name: "Root",
    group: "Places",
    text: "Where a server's installed cards other than ice sit.",
  },
  {
    id: "stack",
    name: "Stack",
    group: "Places",
    aliases: ["runner deck"],
    text: "The Runner's deck. Drawing from an empty stack gets nothing, but doesn't lose the game.",
  },
  { id: "grip", name: "Grip", group: "Places", aliases: ["runner hand"], text: "The Runner's hand. Damage trashes cards from it." },
  { id: "heap", name: "Heap", group: "Places", aliases: ["runner discard"], text: "The Runner's discard pile." },
  {
    id: "rig",
    name: "Rig",
    group: "Places",
    text: "Where the Runner's installed programs, hardware and resources are.",
  },
  {
    id: "score-area",
    name: "Score area",
    group: "Places",
    aliases: ["scored agendas", "stolen agendas"],
    text: "Where each player's scored or stolen agendas sit. Their agenda points add up toward 7.",
  },
] as const satisfies readonly GlossaryEntry[];

export type GlossaryId = (typeof GLOSSARY)[number]["id"];

/** The DOM id of an entry in the glossary drawer, for deep links and tests. */
export function glossaryEntryDomId(id: GlossaryId): string {
  return `glossary-${id}`;
}

/** Card-text symbols read as words, so "click" finds "[click]". */
function searchableText(text: string): string {
  return text.replace(/\[([a-z-]+)\]/g, " $1 ").toLowerCase();
}

/**
 * Entries matching `query`, best first: names that start with it, then names
 * or other words containing it, then entries whose text mentions it. Ties
 * keep glossary order. An empty query matches everything.
 */
export function searchGlossary(query: string): GlossaryEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...GLOSSARY];
  const ranked: { entry: GlossaryEntry; rank: number; index: number }[] = [];
  GLOSSARY.forEach((entry: GlossaryEntry, index) => {
    const name = entry.name.toLowerCase();
    const words = [name, ...(entry.aliases ?? []).map((alias) => alias.toLowerCase())];
    let rank: number | null = null;
    if (words.some((word) => word.startsWith(q))) rank = 0;
    else if (words.some((word) => word.includes(q))) rank = 1;
    else if (searchableText(entry.text).includes(q)) rank = 2;
    if (rank !== null) ranked.push({ entry, rank, index });
  });
  return ranked.sort((a, b) => a.rank - b.rank || a.index - b.index).map((r) => r.entry);
}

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
