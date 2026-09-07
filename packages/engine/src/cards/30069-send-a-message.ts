import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Send a Message (Agenda - Security). Printed text: "When this agenda is
 * scored or stolen, you may rez 1 installed piece of ice, ignoring all
 * costs." "May [beneficial, costless]" always happens (see
 * docs/RULES_QUESTIONS.md); which ice, if several are unrezzed, is
 * randomized.
 */
const sendAMessage: CardScript = {
  code: asCardCode("30069"),
  triggers: [
    { window: "scored", matchEvent: { cardId: "$self" }, effect: { kind: "rezRandomUnrezzedIceIgnoringCost" } },
    { window: "stolen", matchEvent: { cardId: "$self" }, effect: { kind: "rezRandomUnrezzedIceIgnoringCost" } },
  ],
};

export default sendAMessage;
