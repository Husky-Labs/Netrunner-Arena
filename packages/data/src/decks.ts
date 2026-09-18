import { getCard } from "./cards.generated.js";
import { asCardCode, type CardCode } from "./types.js";

/**
 * The preconstructed decks (spec §8). Every list is an official Null Signal
 * Games list, card for card; docs/DECKS.md has the sources. `cards` never
 * includes the identity.
 */
export interface DeckDef {
  id: string;
  name: string;
  side: "corp" | "runner";
  identity: CardCode;
  cards: Readonly<Record<CardCode, number>>;
  /** Where the list comes from. */
  source: string;
}

function deck(def: Omit<DeckDef, "identity" | "cards"> & { identity: string; cards: Record<string, number> }): DeckDef {
  return { ...def, identity: asCardCode(def.identity), cards: def.cards as Record<CardCode, number> };
}

const SAMPLE_DECKLISTS =
  "Null Signal Games, “Getting Started: Sample Decklists” (System Gateway-only decks, by Grey “CritHitD20” Tongue), https://nullsignal.games/players/getting-started-sample-decklists/";

/** The System Gateway starter decks (CR §1.4.1a: not legal under full deckbuilding rules). */
export const TUTORIAL_DECKS: readonly DeckDef[] = [
  deck({
    id: "tutorial-catalyst",
    name: "System Gateway Starter Runner",
    side: "runner",
    identity: "30076",
    source:
      "Null Signal Games, “Learn to Play: Runner”, https://nullsignal.games/players/learn-to-play/learn-to-play-runner/ (NetrunnerDB decklist d71397b7-af7b-475c-8984-18360a64f6ee)",
    cards: {
      "30006": 2, // Cleaver
      "30012": 2, // Tread Lightly
      "30013": 1, // Docklands Pass
      "30014": 1, // Pennyshaver
      "30015": 2, // Carmen
      "30018": 1, // Red Team
      "30020": 2, // Creative Commission
      "30021": 2, // VRcation
      "30026": 2, // Unity
      "30027": 2, // Telework Contract
      "30028": 3, // Jailbreak
      "30029": 2, // Overclock
      "30030": 3, // Sure Gamble
      "30032": 2, // Mayfly
      "30033": 2, // Smartware Distributor
      "30034": 1, // Verbal Plasticity
    },
  }),
  deck({
    id: "tutorial-syndicate",
    name: "System Gateway Starter Corp",
    side: "corp",
    identity: "30077",
    source:
      "Null Signal Games, “Learn to Play: Corp”, https://nullsignal.games/players/learn-to-play/learn-to-play-corp/ (NetrunnerDB decklist 0665c5c7-f7f1-4674-86b5-ca4e371888f2)",
    cards: {
      "30037": 2, // Nico Campaign
      "30039": 2, // Brân 1.0
      "30040": 2, // Seamless Launch
      "30042": 1, // Manegarm Skunkworks
      "30045": 2, // Urtica Cipher
      "30046": 2, // Diviner
      "30047": 2, // Karunā
      "30064": 2, // Government Subsidy
      "30067": 3, // Offworld Office
      "30069": 2, // Send a Message
      "30070": 2, // Superconducting Hub
      "30071": 2, // Regolith Mining License
      "30072": 3, // Palisade
      "30073": 2, // Tithe
      "30074": 2, // Whitespace
      "30075": 3, // Hedge Fund
    },
  }),
];

/** One deck per faction identity, each legal under CR §1.4. */
export const STANDARD_DECKS: readonly DeckDef[] = [
  deck({
    id: "party-hard",
    name: "Party Hard",
    side: "runner",
    identity: "30001",
    source: `${SAMPLE_DECKLISTS} (NetrunnerDB decklist 4d5bc20d-5ff2-4792-bc79-226d3bb2de8f)`,
    cards: {
      "30002": 3, // Wildcat Strike
      "30003": 3, // Carnivore
      "30004": 3, // Botulus
      "30005": 2, // Buzzsaw
      "30006": 2, // Cleaver
      "30007": 3, // Fermenter
      "30008": 2, // Leech
      "30009": 3, // Cookbook
      "30013": 2, // Docklands Pass
      "30015": 2, // Carmen
      "30022": 3, // DZMZ Optimizer
      "30029": 3, // Overclock
      "30030": 3, // Sure Gamble
      "30033": 3, // Smartware Distributor
      "30034": 3, // Verbal Plasticity
    },
  }),
  deck({
    id: "stolen-goods",
    name: "Stolen Goods",
    side: "runner",
    identity: "30010",
    source: `${SAMPLE_DECKLISTS} (NetrunnerDB decklist e6cfb890-c28d-453b-a8aa-57cda3a7ebf8)`,
    cards: {
      "30005": 2, // Buzzsaw
      "30008": 2, // Leech
      "30011": 2, // Mutual Favor
      "30012": 3, // Tread Lightly
      "30013": 2, // Docklands Pass
      "30014": 3, // Pennyshaver
      "30015": 2, // Carmen
      "30016": 2, // Marjanah
      "30018": 3, // Red Team
      "30021": 3, // VRcation
      "30024": 1, // Conduit
      "30028": 3, // Jailbreak
      "30029": 3, // Overclock
      "30030": 3, // Sure Gamble
      "30031": 1, // T400 Memory Diamond
      "30033": 3, // Smartware Distributor
      "30034": 2, // Verbal Plasticity
    },
  }),
  deck({
    id: "planning-ahead",
    name: "Planning Ahead",
    side: "runner",
    identity: "30019",
    source: `${SAMPLE_DECKLISTS} (NetrunnerDB decklist d14197a6-74dd-47d0-a6e7-886d75153d8d)`,
    cards: {
      "30006": 2, // Cleaver
      "30012": 2, // Tread Lightly
      "30017": 3, // Tranquilizer
      "30020": 3, // Creative Commission
      "30021": 3, // VRcation
      "30022": 3, // DZMZ Optimizer
      "30023": 2, // Pantograph
      "30024": 2, // Conduit
      "30025": 2, // Echelon
      "30026": 2, // Unity
      "30027": 3, // Telework Contract
      "30028": 3, // Jailbreak
      "30030": 3, // Sure Gamble
      "30032": 2, // Mayfly
      "30033": 3, // Smartware Distributor
      "30034": 2, // Verbal Plasticity
    },
  }),
  deck({
    id: "discretion-advised",
    name: "Discretion Advised",
    side: "corp",
    identity: "30035",
    source: `${SAMPLE_DECKLISTS} (NetrunnerDB decklist 2e178470-fafa-4dfd-b797-b2413b5cc613)`,
    cards: {
      "30036": 1, // Luminal Transubstantiation
      "30037": 3, // Nico Campaign
      "30038": 3, // Ansel 1.0
      "30039": 2, // Brân 1.0
      "30040": 2, // Seamless Launch
      "30041": 2, // Sprint
      "30042": 2, // Manegarm Skunkworks
      "30045": 3, // Urtica Cipher
      "30056": 3, // Predictive Planogram
      "30063": 1, // Pharos
      "30064": 3, // Government Subsidy
      "30067": 3, // Offworld Office
      "30069": 3, // Send a Message
      "30070": 1, // Superconducting Hub
      "30072": 3, // Palisade
      "30073": 3, // Tithe
      "30074": 3, // Whitespace
      "30075": 3, // Hedge Fund
    },
  }),
  deck({
    id: "advanced-yomi",
    name: "Advanced Yomi",
    side: "corp",
    identity: "30043",
    source: `${SAMPLE_DECKLISTS} (NetrunnerDB decklist c0122ed3-c9b7-446c-bf2b-01e207f22982)`,
    cards: {
      "30038": 1, // Ansel 1.0
      "30044": 1, // Longevity Serum
      "30045": 3, // Urtica Cipher
      "30046": 3, // Diviner
      "30047": 3, // Karunā
      "30048": 3, // Hansei Review
      "30050": 2, // Anoetic Void
      "30053": 3, // Spin Doctor
      "30061": 3, // Clearinghouse
      "30067": 3, // Offworld Office
      "30068": 2, // Orbital Superiority
      "30069": 2, // Send a Message
      "30071": 3, // Regolith Mining License
      "30072": 3, // Palisade
      "30073": 3, // Tithe
      "30074": 3, // Whitespace
      "30075": 3, // Hedge Fund
    },
  }),
  deck({
    id: "hyper-velocity",
    name: "Hyper Velocity",
    side: "corp",
    identity: "30051",
    source: `${SAMPLE_DECKLISTS} (NetrunnerDB decklist c8f08617-26df-4deb-8fab-415c9dddd9e1)`,
    cards: {
      "30042": 2, // Manegarm Skunkworks
      "30048": 3, // Hansei Review
      "30049": 2, // Neurospike
      "30052": 1, // Tomorrowʼs Headline
      "30053": 3, // Spin Doctor
      "30054": 3, // Funhouse
      "30055": 3, // Ping
      "30056": 3, // Predictive Planogram
      "30057": 3, // Public Trail
      "30058": 2, // AMAZE Amusements
      "30068": 3, // Orbital Superiority
      "30069": 3, // Send a Message
      "30070": 1, // Superconducting Hub
      "30072": 3, // Palisade
      "30073": 3, // Tithe
      "30074": 3, // Whitespace
      "30075": 3, // Hedge Fund
    },
  }),
  deck({
    id: "quick-and-dirty",
    name: "Quick and Dirty",
    side: "corp",
    identity: "30059",
    source: `${SAMPLE_DECKLISTS} (NetrunnerDB decklist 5c7d19c1-ce7b-40ab-811e-e4481078751c)`,
    cards: {
      "30041": 2, // Sprint
      "30054": 2, // Funhouse
      "30056": 3, // Predictive Planogram
      "30057": 3, // Public Trail
      "30060": 1, // Above the Law
      "30062": 3, // Ballista
      "30063": 3, // Pharos
      "30064": 3, // Government Subsidy
      "30065": 3, // Retribution
      "30066": 2, // Malapert Data Vault
      "30067": 3, // Offworld Office
      "30068": 2, // Orbital Superiority
      "30069": 2, // Send a Message
      "30072": 3, // Palisade
      "30073": 3, // Tithe
      "30074": 3, // Whitespace
      "30075": 3, // Hedge Fund
    },
  }),
];

export const DECKS: readonly DeckDef[] = [...TUTORIAL_DECKS, ...STANDARD_DECKS];

export function getDeck(id: string): DeckDef {
  const found = DECKS.find((d) => d.id === id);
  if (!found) throw new Error(`Unknown deck: ${id}`);
  return found;
}

/** The deck an identity plays. Every identity in the card pool has exactly one. */
export function deckForIdentity(identity: CardCode): DeckDef {
  const found = DECKS.find((d) => d.identity === identity);
  if (!found) throw new Error(`No deck for identity ${identity}`);
  return found;
}

/** The deck as a flat list of codes, one entry per copy — what `newGame` takes. */
export function deckCodes(deckDef: DeckDef): CardCode[] {
  return Object.entries(deckDef.cards).flatMap(([code, count]) => Array.from({ length: count as number }, () => asCardCode(code)));
}

export function deckSize(deckDef: Pick<DeckDef, "cards">): number {
  return Object.values(deckDef.cards).reduce((sum: number, n) => sum + (n as number), 0);
}

/** CR §1.4.6: the fewest agenda points a Corp deck of `size` cards may hold; it may hold one more. */
export function minimumAgendaPoints(size: number): number {
  return 2 * Math.floor(size / 5) + 2;
}

/**
 * Deckbuilding validation (spec §5.5, CR §1.4). Returns one message per
 * broken rule, each starting with the CR number; an empty list is a legal
 * deck. Neutral cards are in every faction.
 */
export function validateDeck(deckDef: Pick<DeckDef, "side" | "identity" | "cards">): string[] {
  const errors: string[] = [];
  const identity = getCard(deckDef.identity);
  if (identity.typeCode !== "identity") return [`1.4.1: ${identity.title} is not an identity`];
  if (identity.sideCode !== deckDef.side) errors.push(`1.4.1: ${identity.title} is not a ${deckDef.side} identity`);
  if (identity.influenceLimit === null) errors.push(`1.4.1a: ${identity.title} is legal only with its System Gateway starter deck`);

  const size = deckSize(deckDef);
  if (size < identity.minimumDeckSize) errors.push(`1.4.3: ${size} cards, below the minimum of ${identity.minimumDeckSize}`);

  let influence = 0;
  let agendaPoints = 0;
  const copiesByTitle = new Map<string, { copies: number; limit: number }>();
  for (const [code, count] of Object.entries(deckDef.cards) as [CardCode, number][]) {
    const card = getCard(code);
    if (card.typeCode === "identity") errors.push(`1.4.4: ${card.title} is an identity`);
    if (card.sideCode !== deckDef.side) errors.push(`1.4.4: ${card.title} is a ${card.sideCode} card`);
    const outOfFaction = card.factionCode !== identity.factionCode && !card.factionCode.startsWith("neutral");
    if (outOfFaction && card.typeCode !== "identity") {
      if (card.influenceCost === null) errors.push(`1.4.4: ${card.title} is out of faction and has no influence cost`);
      else influence += card.influenceCost * count;
    }
    if (card.typeCode === "agenda") agendaPoints += card.agendaPoints * count;
    const seen = copiesByTitle.get(card.title);
    copiesByTitle.set(card.title, { copies: (seen?.copies ?? 0) + count, limit: Math.min(3, card.deckLimit, seen?.limit ?? 3) });
  }
  // By name, at most 3, or fewer where the card says "Limit 1 per deck".
  for (const [title, { copies, limit }] of copiesByTitle) {
    if (copies > limit) errors.push(`1.4.7: ${copies} copies of ${title}, above its limit of ${limit}`);
  }

  if (identity.influenceLimit !== null && influence > identity.influenceLimit) {
    errors.push(`1.4.5: ${influence} influence, above ${identity.title}'s limit of ${identity.influenceLimit}`);
  }
  if (deckDef.side === "corp") {
    const min = minimumAgendaPoints(size);
    if (agendaPoints < min || agendaPoints > min + 1) errors.push(`1.4.6: ${agendaPoints} agenda points in ${size} cards; needs ${min}–${min + 1}`);
  }
  return errors;
}
