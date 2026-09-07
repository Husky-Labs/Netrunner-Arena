import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Pharos (Barrier). Printed text: "You can advance this ice. It gets +5
 * strength while there are 3 or more hosted advancement counters.
 * Subroutine Give the Runner 1 tag. Subroutine End the run. Subroutine End
 * the run." "You can advance this ice" is handled generically by
 * `canAdvance` (any installed ice/root card is a legal advance target —
 * see actions/misc.ts); nothing extra to script for that part.
 */
const pharos: CardScript = {
  code: asCardCode("30063"),
  strengthModifier: { condition: { kind: "selfAdvancementCounterAtLeast", amount: 3 }, amount: 5 },
  subroutines: [
    { text: "Give the Runner 1 tag.", effect: { kind: "giveTag", amount: 1 } },
    { text: "End the run.", effect: { kind: "endTheRun" } },
    { text: "End the run.", effect: { kind: "endTheRun" } },
  ],
};

export default pharos;
