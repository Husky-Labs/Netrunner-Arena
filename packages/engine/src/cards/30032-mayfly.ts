import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/** Mayfly (Icebreaker - AI). Printed text: "Interface -> 1 credit: Break 1 subroutine. When this run ends, trash this program. 1 credit: +1 strength." No subtype filter — an AI breaker can break any ice's subroutines. */
const mayfly: CardScript = {
  code: asCardCode("30032"),
  breakAbilities: [{ cost: { credits: 1 }, maxSubs: 1 }],
  pumpAbilities: [{ cost: { credits: 1 }, strengthBoost: 1 }],
  triggers: [{ window: "run-complete", effect: { kind: "trashSelf" } }],
};

export default mayfly;
