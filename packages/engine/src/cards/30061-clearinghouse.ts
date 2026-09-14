import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Clearinghouse (Asset - Hostile, cost 0, trash 3). Printed text: "You can
 * advance this asset. When your turn begins, you may trash this asset to
 * do 1 meat damage for each hosted advancement counter."
 *
 * "You can advance this asset" is opted into via `canBeAdvanced` (CR
 * §5.2.6f: only agendas are advanceable by default — see actions/misc.ts's
 * `canAdvance`). The "may trash for damage" is a genuine strategic
 * decision (destroying your own board for a damage swing, not a costless
 * "always good" choice), so it uses the real `choice` effect rather than
 * always-happens.
 *
 * Trashing is the cost, so it happens first, and the asset is gone even
 * when the damage flatlines the Runner. The damage counts the counters it
 * had when trashed (`EffectContext.lastKnownCounters`). The prompt names
 * that amount, filled in from its counters when the prompt comes up.
 */
const clearinghouse: CardScript = {
  code: asCardCode("30061"),
  canBeAdvanced: true,
  triggers: [
    {
      window: "turn-begins",
      side: "corp",
      matchEvent: { side: "corp" },
      effect: {
        kind: "choice",
        side: "corp",
        text: "Clearinghouse: trash it to do {advancement} meat damage?",
        options: [
          {
            id: "trash-for-damage",
            label: "Trash to do {advancement} meat damage",
            effect: { kind: "sequence", effects: [{ kind: "trashSelf" }, { kind: "meatDamagePerSelfAdvancementCounter", base: 0 }] },
          },
          { id: "keep", label: "Keep it installed", effect: { kind: "sequence", effects: [] } },
        ],
      },
    },
  ],
};

export default clearinghouse;
