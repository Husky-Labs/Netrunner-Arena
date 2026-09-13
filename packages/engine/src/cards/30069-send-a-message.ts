import { asCardCode } from "@netrunner/data";
import type { CardScript, Effect } from "./types.js";

const rezOneIce: Effect = {
  kind: "chooseCards",
  side: "corp",
  pool: { zone: "installedIce", unrezzedOnly: true },
  action: { kind: "rezIgnoringCost" },
  count: 1,
  optional: true,
  text: "Send a Message: you may rez 1 installed piece of ice, ignoring all costs",
};

/**
 * Send a Message (Agenda - Security). Printed text: "When this agenda is
 * scored or stolen, you may rez 1 installed piece of ice, ignoring all
 * costs." The Corp chooses the ice, or declines — on a steal too, in the
 * middle of the Runner's turn.
 */
const sendAMessage: CardScript = {
  code: asCardCode("30069"),
  triggers: [
    { window: "scored", matchEvent: { cardId: "$self" }, effect: rezOneIce },
    { window: "stolen", matchEvent: { cardId: "$self" }, effect: rezOneIce },
  ],
};

export default sendAMessage;
