import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Pantograph (Hardware - Console). Printed text: "+1 mu Whenever an agenda
 * is scored or stolen, gain 1 credit. Then, you may install 1 card from
 * your grip. Limit 1 console per player."
 *
 * The install is a real choice among eligible grip cards (spec §6.6), not a
 * random pick — installing the wrong card would be actively harmful, unlike
 * the symmetric-target stopgaps used elsewhere. It costs no click, but the
 * card's install cost is paid as usual. Trojans are excluded from
 * eligibility (see docs/RULES_QUESTIONS.md / effects/types.ts).
 */
const pantograph: CardScript = {
  code: asCardCode("30023"),
  onInstall: { kind: "modifyMaxMemoryUnits", amount: 1 },
  triggers: [
    {
      window: "scored",
      effect: {
        kind: "sequence",
        effects: [
          { kind: "gainCredits", side: "runner", amount: 1 },
          { kind: "installFromGrip", side: "runner" },
        ],
      },
    },
    {
      window: "stolen",
      effect: {
        kind: "sequence",
        effects: [
          { kind: "gainCredits", side: "runner", amount: 1 },
          { kind: "installFromGrip", side: "runner" },
        ],
      },
    },
  ],
};

export default pantograph;
