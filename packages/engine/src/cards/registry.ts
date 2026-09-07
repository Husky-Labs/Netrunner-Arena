import type { CardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";
import rene from "./30001-rene-loup-arcemont.js";
import sureGamble from "./30030-sure-gamble.js";
import cleaver from "./30006-cleaver.js";
import ping from "./30055-ping.js";
import palisade from "./30072-palisade.js";
import hedgeFund from "./30075-hedge-fund.js";

const REGISTRY: Record<string, CardScript> = Object.fromEntries(
  [rene, sureGamble, cleaver, ping, palisade, hedgeFund].map((script) => [script.code, script])
);

/** A card with no scripted behavior (pure stats) registers nothing and is legal to look up (spec §7.1). */
export function getCardScript(code: CardCode): CardScript | undefined {
  return REGISTRY[code];
}
