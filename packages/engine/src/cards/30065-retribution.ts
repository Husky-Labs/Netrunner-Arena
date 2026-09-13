import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Retribution (Operation). Printed text: "Play only if the Runner is
 * tagged. Trash 1 installed program or piece of hardware." The Corp chooses
 * the card.
 */
const retribution: CardScript = {
  code: asCardCode("30065"),
  playCondition: { kind: "runnerTagged" },
  onPlay: {
    kind: "chooseCards",
    side: "corp",
    pool: { zone: "installedRunner", cardTypes: ["program", "hardware"] },
    action: { kind: "trash" },
    count: 1,
    text: "Retribution: choose an installed program or piece of hardware to trash",
  },
};

export default retribution;
