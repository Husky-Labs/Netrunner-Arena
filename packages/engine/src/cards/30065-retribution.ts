import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Retribution (Operation). Printed text: "Play only if the Runner is
 * tagged. Trash 1 installed program or piece of hardware." Target among
 * multiple eligible cards is randomized (see docs/RULES_QUESTIONS.md).
 */
const retribution: CardScript = {
  code: asCardCode("30065"),
  playCondition: { kind: "runnerTagged" },
  onPlay: { kind: "trashRandomInstalledRunnerCard", cardTypes: ["program", "hardware"] },
};

export default retribution;
