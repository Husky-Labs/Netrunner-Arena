import type { CardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";
import cleaver from "./30006-cleaver.js";
import ping from "./30055-ping.js";
import palisade from "./30072-palisade.js";

const REGISTRY: Record<string, CardScript> = Object.fromEntries(
  [cleaver, ping, palisade].map((script) => [script.code, script])
);

/** A card with no scripted behavior (pure stats) registers nothing and is legal to look up (spec §7.1). */
export function getCardScript(code: CardCode): CardScript | undefined {
  return REGISTRY[code];
}
