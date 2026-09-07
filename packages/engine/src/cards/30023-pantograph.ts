import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Pantograph (Hardware - Console). Printed text: "+1 mu Whenever an agenda
 * is scored or stolen, gain 1 credit. Then, you may install 1 card from
 * your grip. Limit 1 console per player."
 *
 * PARTIAL SCRIPT: the +1 mu and the credit gain are implemented; the
 * optional free install from the grip is not (it needs a real "choose a
 * card from your hand to install for free" prompt, a bigger primitive than
 * this pass's random-choice stand-ins are a good fit for — installing the
 * wrong card for the Runner would be actively harmful, unlike randomly
 * picking among otherwise-symmetric trash targets). Don't mark this card
 * done in docs/CARD_STATUS.md until that's in.
 */
const pantograph: CardScript = {
  code: asCardCode("30023"),
  onInstall: { kind: "modifyMaxMemoryUnits", amount: 1 },
  triggers: [
    { window: "scored", effect: { kind: "gainCredits", side: "runner", amount: 1 } },
    { window: "stolen", effect: { kind: "gainCredits", side: "runner", amount: 1 } },
  ],
};

export default pantograph;
