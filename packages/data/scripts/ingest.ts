#!/usr/bin/env tsx
/**
 * Data ingest (spec §4). Reads the vendored netrunner-cards-json v1 files
 * (packages/data/vendor/, pinned to SOURCE_SHA below), validates them against
 * the Zod schema in ../src/schema.ts, and emits ../src/cards.generated.ts.
 *
 * Run with: pnpm --filter @netrunner/data run ingest
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  RawCardListSchema,
  RawCycleListSchema,
  RawPackListSchema,
  type RawCard,
} from "../src/schema.js";
import { asCardCode, type CardDef } from "../src/types.js";

// Pinned commit of https://github.com/Null-Signal-Games/netrunner-cards-json
// (the project moved from NetrunnerDB/netrunner-cards-json to this org/name;
// spec §2 names the former, this is its successor at the same content).
const SOURCE_SHA = "69a34d7d425d08a785f64e508ac0f05019e11ad9";
const SOURCE_REPO = "https://github.com/Null-Signal-Games/netrunner-cards-json";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const vendorDir = path.join(__dirname, "..", "vendor");
const outFile = path.join(__dirname, "..", "src", "cards.generated.ts");

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(path.join(vendorDir, file), "utf-8"));
}

const rawCards = RawCardListSchema.parse(readJson("sg.json"));
RawPackListSchema.parse(readJson("packs.json"));
RawCycleListSchema.parse(readJson("cycles.json"));

function parseSubtypes(keywords: string | null | undefined): string[] {
  if (!keywords) return [];
  return keywords.split(" - ");
}

function toCardDef(raw: RawCard): CardDef {
  const common = {
    code: asCardCode(raw.code),
    title: raw.title,
    sideCode: raw.side_code,
    factionCode: raw.faction_code,
    subtypes: parseSubtypes(raw.keywords),
    text: raw.text ?? "",
    flavor: raw.flavor ?? null,
    deckLimit: raw.deck_limit,
    quantity: raw.quantity,
    packCode: raw.pack_code,
    position: raw.position,
    uniqueness: raw.uniqueness,
  } as const;

  switch (raw.type_code) {
    case "identity":
      return {
        ...common,
        typeCode: "identity",
        minimumDeckSize: assertNumber(raw.minimum_deck_size, raw, "minimum_deck_size"),
        influenceLimit: raw.influence_limit ?? null,
        baseLink: raw.base_link ?? null,
      };
    case "agenda":
      return {
        ...common,
        typeCode: "agenda",
        advancementCost: assertNumber(raw.advancement_cost, raw, "advancement_cost"),
        agendaPoints: assertNumber(raw.agenda_points, raw, "agenda_points"),
        influenceCost: null,
      };
    case "ice":
      return {
        ...common,
        typeCode: "ice",
        cost: assertNumber(raw.cost, raw, "cost"),
        strength: raw.strength ?? null,
        trashCost: raw.trash_cost ?? null,
        influenceCost: assertNumber(raw.faction_cost, raw, "faction_cost"),
      };
    case "asset":
      return {
        ...common,
        typeCode: "asset",
        cost: assertNumber(raw.cost, raw, "cost"),
        trashCost: raw.trash_cost ?? null,
        influenceCost: assertNumber(raw.faction_cost, raw, "faction_cost"),
      };
    case "upgrade":
      return {
        ...common,
        typeCode: "upgrade",
        cost: assertNumber(raw.cost, raw, "cost"),
        trashCost: raw.trash_cost ?? null,
        influenceCost: assertNumber(raw.faction_cost, raw, "faction_cost"),
      };
    case "operation":
      return {
        ...common,
        typeCode: "operation",
        cost: raw.cost ?? null,
        trashCost: raw.trash_cost ?? null,
        influenceCost: assertNumber(raw.faction_cost, raw, "faction_cost"),
      };
    case "event":
      return {
        ...common,
        typeCode: "event",
        cost: raw.cost ?? null,
        influenceCost: assertNumber(raw.faction_cost, raw, "faction_cost"),
      };
    case "hardware":
      return {
        ...common,
        typeCode: "hardware",
        cost: raw.cost ?? null,
        memoryCost: raw.memory_cost ?? null,
        influenceCost: assertNumber(raw.faction_cost, raw, "faction_cost"),
      };
    case "program":
      return {
        ...common,
        typeCode: "program",
        cost: raw.cost ?? null,
        memoryCost: raw.memory_cost ?? null,
        strength: raw.strength ?? null,
        influenceCost: assertNumber(raw.faction_cost, raw, "faction_cost"),
      };
    case "resource":
      return {
        ...common,
        typeCode: "resource",
        cost: raw.cost ?? null,
        trashCost: raw.trash_cost ?? null,
        influenceCost: assertNumber(raw.faction_cost, raw, "faction_cost"),
      };
  }
}

function assertNumber(
  value: number | null | undefined,
  raw: RawCard,
  field: string
): number {
  if (typeof value !== "number") {
    throw new Error(`Card ${raw.code} (${raw.title}) is missing required field '${field}'`);
  }
  return value;
}

const cards = rawCards.map(toCardDef).sort((a, b) => a.code.localeCompare(b.code));

// --- Sanity assertions (spec §4.4) — fail loudly, not silently. ---
if (cards.length !== 77) {
  throw new Error(`Expected exactly 77 cards, got ${cards.length}`);
}
const codes = cards.map((c) => c.code);
for (let i = 0; i < 77; i++) {
  const expected = String(30001 + i);
  if (codes[i] !== expected) {
    throw new Error(`Expected code ${expected} at index ${i}, got ${codes[i]}`);
  }
}

const typeCounts: Record<string, number> = {};
const sideCounts: Record<string, number> = {};
for (const c of cards) {
  typeCounts[c.typeCode] = (typeCounts[c.typeCode] ?? 0) + 1;
  sideCounts[c.sideCode] = (sideCounts[c.sideCode] ?? 0) + 1;
}
const expectedTypeCounts: Record<string, number> = {
  identity: 9,
  event: 8,
  hardware: 6,
  program: 12,
  resource: 5,
  agenda: 8,
  asset: 5,
  ice: 11,
  operation: 9,
  upgrade: 4,
};
for (const [type, expected] of Object.entries(expectedTypeCounts)) {
  if (typeCounts[type] !== expected) {
    throw new Error(
      `Expected ${expected} cards of type '${type}', got ${typeCounts[type] ?? 0}`
    );
  }
}
const expectedSideCounts = { runner: 35, corp: 42 };
if (sideCounts["runner"] !== expectedSideCounts.runner || sideCounts["corp"] !== expectedSideCounts.corp) {
  throw new Error(
    `Expected ${expectedSideCounts.runner} runner / ${expectedSideCounts.corp} corp cards, got ${JSON.stringify(sideCounts)}`
  );
}

const header = `// GENERATED FILE — do not edit by hand.
// Produced by packages/data/scripts/ingest.ts from
// ${SOURCE_REPO} @ ${SOURCE_SHA}
// Run \`pnpm --filter @netrunner/data run ingest\` to regenerate.

import type { CardCode, CardDef } from "./types.js";
import { asCardCode } from "./types.js";

export const SOURCE_SHA = ${JSON.stringify(SOURCE_SHA)};
export const SOURCE_REPO = ${JSON.stringify(SOURCE_REPO)};
`;

const cardsWithBrandedCode = cards.map((c) => ({ ...c, code: `asCardCode(${JSON.stringify(c.code)})` }));

function serializeCard(card: (typeof cardsWithBrandedCode)[number]): string {
  const entries = Object.entries(card).map(([k, v]) => {
    if (k === "code") return `  ${k}: ${v as string},`;
    return `  ${k}: ${JSON.stringify(v)},`;
  });
  return `{\n${entries.join("\n")}\n}`;
}

const arrayLiteral = `[\n${cards
  .map((_, i) => serializeCard(cardsWithBrandedCode[i]!))
  .join(",\n")}\n] satisfies readonly CardDef[];`;

const body = `
export const ALL_CARDS: readonly CardDef[] = ${arrayLiteral}

export const CARDS_BY_CODE: Readonly<Record<CardCode, CardDef>> = Object.freeze(
  Object.fromEntries(ALL_CARDS.map((c) => [c.code, c]))
);

export function getCard(code: CardCode): CardDef {
  const card = CARDS_BY_CODE[code];
  if (!card) throw new Error(\`Unknown card code: \${code}\`);
  return card;
}
`;

writeFileSync(outFile, header + body);
console.log(`Wrote ${cards.length} cards to ${outFile}`);
