import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Ansel 1.0 (Sentry - Bioroid - Destroyer, cost 6, str 4). Printed text:
 * "Lose [click]: Break 1 subroutine on this ice. Only the Runner can use
 * this ability. Subroutine Trash 1 installed Runner card. Subroutine You
 * may install 1 card from HQ or Archives. Subroutine The Runner cannot
 * steal or trash Corp cards for the remainder of this run."
 *
 * The Corp chooses which Runner card to trash; the remaining subroutines
 * resolve once it has. The second subroutine ("may install 1 card from HQ
 * or Archives") is not implemented — replicating the Corp's full
 * install-destination logic (agenda/asset needs a remote root, ice needs a
 * server, upgrade needs a server) generically for a "may" effect was judged
 * disproportionate to this one subroutine; it's a documented no-op
 * (conservative: under-delivers rather than installing into a wrong/illegal
 * spot). See docs/RULES_QUESTIONS.md.
 */
const ansel10: CardScript = {
  code: asCardCode("30038"),
  breakAbilities: [{ cost: { clicks: 1 }, selfBreak: true, maxSubs: 1 }],
  subroutines: [
    {
      text: "Trash 1 installed Runner card.",
      effect: {
        kind: "chooseCards",
        side: "corp",
        pool: { zone: "installedRunner" },
        action: { kind: "trash" },
        count: 1,
        text: "Ansel 1.0: choose an installed Runner card to trash",
      },
    },
    { text: "You may install 1 card from HQ or Archives.", effect: { kind: "sequence", effects: [] } },
    { text: "The Runner cannot steal or trash Corp cards for the remainder of this run.", effect: { kind: "preventStealAndTrashForRun" } },
  ],
};

export default ansel10;
