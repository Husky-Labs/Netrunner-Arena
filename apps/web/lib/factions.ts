import type { CardDef } from "@netrunner/data";

/** Every faction a card can belong to. Derived rather than imported: the data package surfaces it through `CardDef`, not as its own export. */
type FactionCode = CardDef["factionCode"];

/**
 * A faction's display name and the accent its half of the home screen is
 * tinted with, so picking an identity recolours the whole side before you
 * read a word of it (`HomeScreen`).
 */
export interface FactionStyle {
  name: string;
  /** A hex colour, fed to `--tint` and mixed into borders, glows and washes. */
  color: string;
}

/**
 * The two neutral factions take their side's own colour rather than a grey.
 * The starter identities (The Catalyst / The Syndicate) are neutral and are
 * what the screen opens on, so a literal neutral grey would drain the colour
 * out of the default first view.
 */
const RUNNER_BLUE = "#00d1ff";
const CORP_RED = "#ff3b38";

export const FACTION_STYLE: Record<FactionCode, FactionStyle> = {
  anarch: { name: "Anarch", color: "#ff6a1f" },
  criminal: { name: "Criminal", color: "#2f7ff0" },
  shaper: { name: "Shaper", color: "#3fb950" },
  adam: { name: "Adam", color: "#c2a24a" },
  apex: { name: "Apex", color: "#a33b3b" },
  "sunny-lebeau": { name: "Sunny Lebeau", color: "#8b7fd4" },
  "neutral-runner": { name: "Neutral", color: RUNNER_BLUE },
  "haas-bioroid": { name: "Haas-Bioroid", color: "#9b6cf0" },
  jinteki: { name: "Jinteki", color: "#e23b4a" },
  nbn: { name: "NBN", color: "#ffcc2f" },
  "weyland-consortium": { name: "Weyland", color: "#1fa87a" },
  "neutral-corp": { name: "Neutral", color: CORP_RED },
};
