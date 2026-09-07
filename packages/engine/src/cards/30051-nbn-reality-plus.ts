import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * NBN: Reality Plus (Identity). Printed text: "The first time each turn the
 * Runner takes a tag, gain 2 credits or draw 2 cards." The "or" is a real
 * choice; we always take the credits (see docs/RULES_QUESTIONS.md — a
 * deterministic pick stands in for player choice until modal-choice prompts
 * exist).
 */
const nbnRealityPlus: CardScript = {
  code: asCardCode("30051"),
  triggers: [{ window: "tagged", side: "corp", once: "turn", effect: { kind: "gainCredits", side: "corp", amount: 2 } }],
};

export default nbnRealityPlus;
