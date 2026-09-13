import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Ballista (Sentry - Destroyer). Printed text: "Subroutine Trash 1 installed
 * program or end the run." A genuine Corp decision between qualitatively
 * different outcomes (uses the real `choice` effect, spec §6.6); trashing
 * then asks which program.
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
          {
            id: "trash-program",
            label: "Trash 1 installed program",
            effect: {
              kind: "chooseCards",
              side: "corp",
              pool: { zone: "installedRunner", cardTypes: ["program"] },
              action: { kind: "trash" },
              count: 1,
              text: "Ballista: choose an installed program to trash",
            },
          },
          { id: "end-run", label: "End the run", effect: { kind: "endTheRun" } },
        ],
      },
    },
  ],
};

export default ballista;
