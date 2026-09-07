import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Cleaver (Icebreaker - Fracter). Printed text: "Interface -> 1 credit:
 * Break up to 2 barrier subroutines. 2 credits: +1 strength."
 * Fully scripted — both abilities are within M4's icebreaker model.
 */
const cleaver: CardScript = {
  code: asCardCode("30006"),
  breakAbilities: [{ cost: { credits: 1 }, subtypeFilter: ["Barrier"], maxSubs: 2 }],
  pumpAbilities: [{ cost: { credits: 2 }, strengthBoost: 1 }],
};

export default cleaver;
