import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Seamless Launch (Operation). Printed text: "Place 2 advancement counters
 * on 1 installed card that you did not install this turn." Target among
 * multiple eligible cards is randomized (see docs/RULES_QUESTIONS.md).
 */
const seamlessLaunch: CardScript = {
  code: asCardCode("30040"),
  onPlay: { kind: "advanceRandomEligibleCard", amount: 2, excludeInstalledThisTurn: true },
};

export default seamlessLaunch;
