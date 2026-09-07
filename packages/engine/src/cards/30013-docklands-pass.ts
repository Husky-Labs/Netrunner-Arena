import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Docklands Pass (Hardware). Printed text: "The first time each turn you
 * breach HQ, access 1 additional card."
 *
 * Special-cased directly in phases/breach.ts (`docklandsPassBonus`) — the
 * only card in the pool needing a server-specific access-count bonus.
 * "Once per turn" is tracked via a flag cleared at every turn-begin like
 * every other such flag.
 */
const docklandsPass: CardScript = {
  code: asCardCode("30013"),
};

export default docklandsPass;
