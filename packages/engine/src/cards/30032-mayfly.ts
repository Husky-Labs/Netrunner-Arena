import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Mayfly (Icebreaker - AI). Printed text: "Interface -> 1 credit: Break 1
 * subroutine. When this run ends, trash this program. 1 credit: +1
 * strength." No subtype filter — an AI breaker can break any ice's
 * subroutines.
 *
 * The trash is part of the break ability, so Mayfly survives runs it didn't
 * break anything in. The flag checked is per turn, which here means per run:
 * the first run Mayfly breaks in ends with it trashed.
 */
const mayfly: CardScript = {
  code: asCardCode("30032"),
  breakAbilities: [{ cost: { credits: 1 }, maxSubs: 1 }],
  pumpAbilities: [{ cost: { credits: 1 }, strengthBoost: 1 }],
  triggers: [{ window: "run-complete", condition: { kind: "selfUsedBreakAbilityThisTurn" }, effect: { kind: "trashSelf" } }],
};

export default mayfly;
