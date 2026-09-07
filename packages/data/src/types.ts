import type { FactionCode, SideCode, TypeCode } from "./schema.js";

export type CardCode = string & { readonly __brand: "CardCode" };

export function asCardCode(code: string): CardCode {
  return code as CardCode;
}

interface CardDefCommon {
  code: CardCode;
  title: string;
  sideCode: SideCode;
  factionCode: FactionCode;
  /** Parsed from the raw `keywords` field (`" - "`-separated). Empty array if none. */
  subtypes: string[];
  /** Raw card text with `[click]`/`[credit]`/etc. tokens intact — see spec §4. */
  text: string;
  flavor: string | null;
  deckLimit: number;
  quantity: number;
  packCode: string;
  position: number;
  uniqueness: boolean;
}

export interface IdentityCardDef extends CardDefCommon {
  typeCode: "identity";
  minimumDeckSize: number;
  /** null for the tutorial identities (The Catalyst / The Syndicate), which track no influence. */
  influenceLimit: number | null;
  /** null for Corp identities (link is a Runner-only stat). */
  baseLink: number | null;
}

export interface AgendaCardDef extends CardDefCommon {
  typeCode: "agenda";
  advancementCost: number;
  agendaPoints: number;
  /** Agendas are faction-locked, not splashable — null means "not applicable", not "free". */
  influenceCost: null;
}

export interface IceCardDef extends CardDefCommon {
  typeCode: "ice";
  cost: number;
  strength: number | null;
  trashCost: number | null;
  influenceCost: number;
}

export interface AssetCardDef extends CardDefCommon {
  typeCode: "asset";
  cost: number;
  trashCost: number | null;
  influenceCost: number;
}

export interface UpgradeCardDef extends CardDefCommon {
  typeCode: "upgrade";
  cost: number;
  trashCost: number | null;
  influenceCost: number;
}

export interface OperationCardDef extends CardDefCommon {
  typeCode: "operation";
  cost: number | null;
  trashCost: number | null;
  influenceCost: number;
}

export interface EventCardDef extends CardDefCommon {
  typeCode: "event";
  cost: number | null;
  influenceCost: number;
}

export interface HardwareCardDef extends CardDefCommon {
  typeCode: "hardware";
  cost: number | null;
  memoryCost: number | null;
  influenceCost: number;
}

export interface ProgramCardDef extends CardDefCommon {
  typeCode: "program";
  cost: number | null;
  memoryCost: number | null;
  strength: number | null;
  influenceCost: number;
}

export interface ResourceCardDef extends CardDefCommon {
  typeCode: "resource";
  cost: number | null;
  trashCost: number | null;
  influenceCost: number;
}

export type CardDef =
  | IdentityCardDef
  | AgendaCardDef
  | IceCardDef
  | AssetCardDef
  | UpgradeCardDef
  | OperationCardDef
  | EventCardDef
  | HardwareCardDef
  | ProgramCardDef
  | ResourceCardDef;

export type CardDefOfType<T extends TypeCode> = Extract<CardDef, { typeCode: T }>;
