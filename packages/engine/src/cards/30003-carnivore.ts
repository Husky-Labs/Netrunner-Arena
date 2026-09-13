import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Carnivore (Hardware - Console). Printed text: "+1 mu Access, once per
 * turn -> Trash 2 cards from your grip: Trash the card you are accessing.
 * Limit 1 console per player."
 *
 * The access-time paid ability is a special case wired directly into
 * `phases/breach.ts` (`findUsableCarnivore`, `payCarnivoreGripCost`) rather
 * than a generic CardScript hook — this is the only card in the pool that
 * needs a mid-access paid ability (CR §7.2.2), so a bespoke addition to the
 * access-trash-decision prompt was more proportionate than a new
 * general-purpose primitive. The Runner chooses which 2 grip cards to trash.
 */
const carnivore: CardScript = {
  code: asCardCode("30003"),
  onInstall: { kind: "modifyMaxMemoryUnits", amount: 1 },
};

export default carnivore;
