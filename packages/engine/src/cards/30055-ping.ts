import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Ping (Barrier). Printed text: "When you rez this ice during a run against
 * this server, give the Runner 1 tag. Subroutine End the run."
 *
 * PARTIAL SCRIPT (M4): only the subroutine is implemented. The "when rezzed"
 * triggered ability needs the trigger-window/effect-queue system (spec
 * §6.6), which is scoped to land alongside M5's card-scripting pass, not
 * built speculatively here. Don't mark this done in docs/CARD_STATUS.md
 * until the trigger is in.
 */
const ping: CardScript = {
  code: asCardCode("30055"),
  subroutines: [{ text: "End the run.", effect: { kind: "endTheRun" } }],
};

export default ping;
