import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Ballista (Sentry - Destroyer). Printed text: "Subroutine Trash 1 installed
 * program or end the run." A genuine Corp decision between qualitatively
 * different outcomes (uses the real `choice` effect, spec §6.6) — trashing a
 * specific program still picks randomly among eligible programs if there are
 * several (see docs/RULES_QUESTIONS.md's existing "which of several
 * symmetric targets" stopgap; that part of the decision is unaffected by
 * this card).
 */
const ballista: CardScript = {
  code: asCardCode("30062"),
  subroutines: [
    {
      text: "Trash 1 installed program or end the run.",
      effect: {
        kind: "choice",
        side: "corp",
        options: [
          { id: "trash-program", label: "Trash 1 installed program", effect: { kind: "trashRandomInstalledRunnerCard", cardTypes: ["program"] } },
          { id: "end-run", label: "End the run", effect: { kind: "endTheRun" } },
        ],
      },
    },
  ],
};

export default ballista;
