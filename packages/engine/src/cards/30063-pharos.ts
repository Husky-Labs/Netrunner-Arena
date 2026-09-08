import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Pharos (Barrier). Printed text: "You can advance this ice. It gets +5
 * strength while there are 3 or more hosted advancement counters.
 * Subroutine Give the Runner 1 tag. Subroutine End the run. Subroutine End
 * the run." "You can advance this ice" is opted into via `canBeAdvanced`
 * (CR §5.2.6f: only agendas are advanceable by default — see
 * actions/misc.ts's `canAdvance`).
 */
const pharos: CardScript = {
  code: asCardCode("30063"),
  canBeAdvanced: true,
  strengthModifier: { condition: { kind: "selfAdvancementCounterAtLeast", amount: 3 }, amount: 5 },
  subroutines: [
    { text: "Give the Runner 1 tag.", effect: { kind: "giveTag", amount: 1 } },
    { text: "End the run.", effect: { kind: "endTheRun" } },
    { text: "End the run.", effect: { kind: "endTheRun" } },
  ],
};

export default pharos;
