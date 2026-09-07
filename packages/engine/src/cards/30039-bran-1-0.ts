import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Brân 1.0 (Barrier - Bioroid, cost 6, str 6). Printed text: "Lose
 * [click]: Break 1 subroutine on this ice. Only the Runner can use this
 * ability. Subroutine You may install 1 piece of ice from HQ or Archives
 * directly inward from this ice, ignoring all costs. Subroutine End the
 * run. Subroutine End the run."
 *
 * The first subroutine ("may install 1 piece of ice... directly inward...
 * ignoring all costs") is not implemented — it needs both the Corp's full
 * install logic and a specific array-position insertion, on top of the
 * same "may install" complexity noted on Ansel 1.0; documented no-op (see
 * docs/RULES_QUESTIONS.md).
 */
const bran10: CardScript = {
  code: asCardCode("30039"),
  breakAbilities: [{ cost: { clicks: 1 }, selfBreak: true, maxSubs: 1 }],
  subroutines: [
    {
      text: "You may install 1 piece of ice from HQ or Archives directly inward from this ice, ignoring all costs.",
      effect: { kind: "sequence", effects: [] },
    },
    { text: "End the run.", effect: { kind: "endTheRun" } },
    { text: "End the run.", effect: { kind: "endTheRun" } },
  ],
};

export default bran10;
