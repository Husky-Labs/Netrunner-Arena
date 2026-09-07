import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Ping (Barrier). Printed text: "When you rez this ice during a run against
 * this server, give the Runner 1 tag. Subroutine End the run."
 *
 * The "during a run against this server" qualifier is always true in this
 * engine: ice can *only* ever be rezzed while it's the piece currently
 * being approached in an active run (see `canRez` — there's no "any time"
 * rez path for ice, per docs/RULES_QUESTIONS.md), so a plain "rezzed"
 * trigger on this card needs no extra condition.
 */
const ping: CardScript = {
  code: asCardCode("30055"),
  triggers: [{ window: "rezzed", matchEvent: { cardId: "$self" }, effect: { kind: "giveTag", amount: 1 } }],
  subroutines: [{ text: "End the run.", effect: { kind: "endTheRun" } }],
};

export default ping;
