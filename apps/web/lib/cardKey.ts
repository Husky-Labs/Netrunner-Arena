import type { CardDef } from "@netrunner/data";
import { AGENDA_POINTS_TO_WIN } from "@netrunner/engine";
import { GLOSSARY, type GlossaryEntry, type GlossaryId } from "./glossary";

/**
 * What a card's printed numbers and words mean, for the key beside the
 * zoomed card (`CardKeyPanel`): a row per stat the card has, named for its
 * type (a rez cost on Corp cards that get rezzed, an install cost on Runner
 * cards that get installed, a play cost on one-shots), then chips for its
 * type, subtypes and the keywords in its text, each explained by its glossary
 * entry. Built from the printed card, plus an installed icebreaker's current
 * strength: nothing hidden.
 */

export interface KeyRow {
  label: string;
  value: string;
  /** A card-text symbol drawn with the value, e.g. "[mu]". */
  symbol?: string;
  /** May use card-text symbols. */
  text: string;
}

export interface KeyChip {
  entryId: GlossaryId;
  name: string;
  text: string;
}

export interface CardKey {
  /** The glossary entry for the card's type, which ? opens. */
  typeEntryId: GlossaryId;
  rows: KeyRow[];
  chips: KeyChip[];
}

const ENTRIES = new Map<string, GlossaryEntry>(GLOSSARY.map((entry) => [entry.id, entry]));
const ORDER = new Map<string, number>(GLOSSARY.map((entry, index) => [entry.id, index]));

/** Subtypes with rules of their own. Every other subtype is explained as "Other subtypes", whose aliases list it. */
export const SUBTYPE_ENTRIES: Readonly<Record<string, GlossaryId>> = {
  Icebreaker: "icebreaker",
  Barrier: "barrier",
  "Code Gate": "code-gate",
  Sentry: "sentry",
  Fracter: "fracter",
  Decoder: "decoder",
  Killer: "killer",
  AI: "ai",
  Virus: "virus",
  Trojan: "trojan",
  Console: "console",
  Run: "run-event",
};

const OTHER_SUBTYPE_TEXT = "A subtype with no rules of its own. It matters only when a card mentions it.";

/** Keywords and symbols worth explaining when a card's text uses them, matched against the lowercased text. */
const KEYWORDS: readonly (readonly [GlossaryId, RegExp])[] = [
  ["clicks", /\[click\]/],
  ["agenda-points", /\bagenda points?\b/],
  ["memory-units", /\[mu\]/],
  ["tags", /\btag/],
  ["link", /\[link\]/],
  ["bad-publicity", /\bbad publicity\b/],
  ["install", /\binstall/],
  ["rez", /\b(de)?rez/],
  ["advance", /\badvanc/],
  ["score", /\bscor(e|ed|es|ing)\b/],
  ["steal", /\bsteal|\bstolen\b/],
  ["access", /\baccess/],
  ["trash", /\[trash\]|\btrash/],
  ["counters", /\bcounters?\b/],
  ["recurring-credits", /\[recurring-credit\]/],
  ["purge", /\bpurge/],
  ["host", /\bhost(s|ed|ing)?\b/],
  ["place", /\bplac(e|ed|es|ing)\b/],
  ["net-damage", /\bnet damage\b/],
  ["meat-damage", /\bmeat damage\b/],
  ["core-damage", /\b(core|brain) damage\b/],
  ["trace", /\btrace/],
  ["expose", /\bexpos/],
  ["bypass", /\bbypass/],
  ["interrupt", /\[interrupt\]/],
  ["run", /\bruns?\b/],
  ["approach", /\bapproach/],
  ["encounter", /\bencounter/],
  ["subroutine", /\[subroutine\]|\bsubroutines?\b/],
  ["end-the-run", /\bend the run\b/],
  ["strength", /\bstrength\b/],
  ["break", /\bbreak|\bbroken\b/],
  ["jack-out", /\bjack out\b/],
  ["successful-run", /\bsuccessful run/],
  ["hq", /\bhq\b/],
  ["rd", /\br&d\b/],
  ["archives", /\barchives\b/],
  ["remote-server", /\bremote server/],
  ["central-servers", /\bcentral server/],
  ["stack", /\bstack\b/],
  ["grip", /\bgrip\b/],
  ["heap", /\bheap\b/],
];

const DECKBUILDING = "Only matters when building a deck. The decks here are ready-made, so it does nothing in play.";

function glossaryText(id: GlossaryId): GlossaryEntry {
  return ENTRIES.get(id)!;
}

function rowsFor(def: CardDef, currentStrength: number | null): KeyRow[] {
  const rows: KeyRow[] = [];
  const cost = (label: string, amount: number | null, text: string) =>
    rows.push({ label, value: amount === null ? "X" : `${amount}c`, text: amount === null ? `${text} The card's text sets it.` : text });
  const trashCost = (amount: number | null) => {
    if (amount !== null) rows.push({ label: "Trash cost", value: `${amount}c`, symbol: "[trash]", text: "What the Runner pays to trash it when they access it." });
  };
  const memory = (amount: number | null) => {
    if (amount !== null) rows.push({ label: "Memory cost", value: `${amount}`, symbol: "[mu]", text: "Memory units (MU) it uses while installed." });
  };

  switch (def.typeCode) {
    case "identity":
      if (def.sideCode === "runner" && def.baseLink !== null) {
        rows.push({ label: "Link", value: `${def.baseLink}`, symbol: "[link]", text: "The Runner's starting link. In a trace, it adds to their strength." });
      }
      rows.push({ label: "Minimum deck size", value: `${def.minimumDeckSize}`, text: DECKBUILDING });
      if (def.influenceLimit !== null) rows.push({ label: "Influence limit", value: `${def.influenceLimit}`, text: DECKBUILDING });
      break;
    case "agenda":
      rows.push({ label: "Advancement requirement", value: `${def.advancementCost}`, text: "Advancement counters it needs before the Corp can score it." });
      rows.push({
        label: "Agenda points",
        value: `${def.agendaPoints}`,
        text: `What it's worth to whoever scores or steals it. ${AGENDA_POINTS_TO_WIN} points wins.`,
      });
      break;
    case "ice": {
      cost("Rez cost", def.cost, "What the Corp pays to rez it, usually as the Runner approaches it.");
      if (def.strength !== null) {
        rows.push({ label: "Strength", value: `${def.strength}`, text: "An icebreaker needs at least this much strength to break its subroutines." });
      }
      const subroutines = def.text.match(/\[subroutine\]/g)?.length ?? 0;
      if (subroutines > 0) {
        rows.push({
          label: subroutines === 1 ? "Subroutine" : "Subroutines",
          value: `${subroutines}`,
          symbol: "[subroutine]",
          text: "Each one fires at the end of an encounter unless the Runner breaks it.",
        });
      }
      trashCost(def.trashCost);
      break;
    }
    case "asset":
    case "upgrade":
      cost("Rez cost", def.cost, "What the Corp pays to rez it, which turns its abilities on.");
      trashCost(def.trashCost);
      break;
    case "operation":
      cost("Play cost", def.cost, "What the Corp pays, with [click], to play it.");
      trashCost(def.trashCost);
      break;
    case "event":
      cost("Play cost", def.cost, "What the Runner pays, with [click], to play it.");
      break;
    case "program":
      cost("Install cost", def.cost, "What the Runner pays, with [click], to install it.");
      memory(def.memoryCost);
      if (def.strength !== null) {
        const now = currentStrength ?? def.strength;
        const changed = now !== def.strength ? `It's ${now} right now; the card says ${def.strength}. ` : "";
        rows.push({
          label: "Strength",
          value: `${now}`,
          text: `${changed}It can break subroutines only on ice with this strength or less, and boosting raises it.`,
        });
      }
      break;
    case "hardware":
      cost("Install cost", def.cost, "What the Runner pays, with [click], to install it.");
      memory(def.memoryCost);
      break;
    case "resource":
      cost("Install cost", def.cost, "What the Runner pays, with [click], to install it.");
      break;
  }

  if ("influenceCost" in def && def.influenceCost !== null && def.influenceCost > 0) {
    rows.push({ label: "Influence", value: `${def.influenceCost}`, text: `The dots on the card. ${DECKBUILDING}` });
  }
  return rows;
}

/** Keywords a row already explains, so they get no chip of their own. */
const ROW_KEYWORDS: Readonly<Record<string, GlossaryId>> = {
  Strength: "strength",
  "Memory cost": "memory-units",
  Link: "link",
  "Agenda points": "agenda-points",
  Subroutine: "subroutine",
  Subroutines: "subroutine",
};

function chipsFor(def: CardDef, rows: readonly KeyRow[]): KeyChip[] {
  const chips: KeyChip[] = [];
  const add = (entryId: GlossaryId, name = glossaryText(entryId).name, text = glossaryText(entryId).text) => {
    if (!chips.some((chip) => chip.name === name)) chips.push({ entryId, name, text });
  };

  add(def.typeCode);
  for (const subtype of def.subtypes) {
    const entryId = SUBTYPE_ENTRIES[subtype];
    if (entryId) add(entryId);
    else add("other-subtypes", subtype, OTHER_SUBTYPE_TEXT);
  }
  if (def.uniqueness) add("unique");

  // Skipped: keywords a row already explains, and on an icebreaker, breaking subroutines, which its chip explains.
  const covered = new Set<GlossaryId>(rows.flatMap((row) => (ROW_KEYWORDS[row.label] ? [ROW_KEYWORDS[row.label]!] : [])));
  if (def.subtypes.includes("Icebreaker")) covered.add("subroutine").add("break");
  // Card text may carry HTML (see `CardText`). "Run" on its own shouldn't come from phrases with entries of their own.
  const text = def.text.replace(/<\/?[a-zA-Z][^>]*>/g, "").toLowerCase();
  const runText = text.replace(/end the run|successful runs?|jack out/g, "");
  const uses = (entryId: GlossaryId, pattern: RegExp) => !covered.has(entryId) && pattern.test(entryId === "run" ? runText : text);
  KEYWORDS.filter(([entryId, pattern]) => uses(entryId, pattern))
    .map(([entryId]) => entryId)
    .sort((a, b) => ORDER.get(a)! - ORDER.get(b)!)
    .forEach((entryId) => add(entryId));
  return chips;
}

/** `currentStrength`: an installed icebreaker's strength right now (`breakerStrength` in lib/labels.ts). */
export function cardKey(def: CardDef, currentStrength: number | null = null): CardKey {
  const rows = rowsFor(def, currentStrength);
  return { typeEntryId: def.typeCode, rows, chips: chipsFor(def, rows) };
}
