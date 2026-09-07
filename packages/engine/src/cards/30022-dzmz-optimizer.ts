import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * DZMZ Optimizer (Hardware). Printed text: "+1 mu The first program you
 * install each turn costs 1 credit less to install."
 *
 * PARTIAL SCRIPT: only +1 mu. The install-cost discount needs a "does
 * another installed card grant a discount to what I'm installing" lookup —
 * different from this pass's `installCostDiscount` (a card discounting its
 * *own* install cost, per cards/types.ts), and not yet built. Don't mark
 * this card done in docs/CARD_STATUS.md until it is.
 */
const dzmzOptimizer: CardScript = {
  code: asCardCode("30022"),
  onInstall: { kind: "modifyMaxMemoryUnits", amount: 1 },
};

export default dzmzOptimizer;
