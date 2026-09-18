import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Carnivore (Hardware - Console). Printed text: "+1 mu Access, once per
 * turn -> Trash 2 cards from your grip: Trash the card you are accessing.
 * Limit 1 console per player."
 */
const carnivore: CardScript = {
  code: asCardCode("30003"),
  onInstall: { kind: "modifyMaxMemoryUnits", amount: 1 },
  trashWhileAccessing: { gripCost: 2 },
};

export default carnivore;
