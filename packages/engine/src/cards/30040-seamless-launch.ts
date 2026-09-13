import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Seamless Launch (Operation). Printed text: "Place 2 advancement counters
 * on 1 installed card that you did not install this turn." The Corp
 * chooses the card.
 */
const seamlessLaunch: CardScript = {
  code: asCardCode("30040"),
  onPlay: {
    kind: "chooseCards",
    side: "corp",
    pool: { zone: "installedCorp", excludeInstalledThisTurn: true },
    action: { kind: "advance", amount: 2 },
    count: 1,
    text: "Seamless Launch: choose a card to place 2 advancement counters on",
  },
};

export default seamlessLaunch;
