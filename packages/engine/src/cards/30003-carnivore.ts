import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Carnivore (Hardware - Console). Printed text: "+1 mu Access, once per
 * turn -> Trash 2 cards from your grip: Trash the card you are accessing.
 * Limit 1 console per player."
 *
 * PARTIAL SCRIPT: only +1 mu. The access-time paid ability (a mid-access
 * decision, CR §7.2.2) needs a real prompt hook into the breach/access flow
 * that doesn't exist yet — the current access model only offers the fixed
 * "pay to trash" decision for cards with a printed trash cost, not an
 * arbitrary paid ability. Don't mark this card done in docs/CARD_STATUS.md
 * until that's in.
 */
const carnivore: CardScript = {
  code: asCardCode("30003"),
  onInstall: { kind: "modifyMaxMemoryUnits", amount: 1 },
};

export default carnivore;
