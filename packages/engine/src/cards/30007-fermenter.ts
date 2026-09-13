import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Fermenter (Virus program). Printed text: "When you install this program
 * and when your turn begins, place 1 virus counter on this program. click,
 * trash: Gain 2 credits for each hosted virus counter."
 */
const fermenter: CardScript = {
  code: asCardCode("30007"),
  onInstall: { kind: "addVirusCounterToSelf", amount: 1 },
  triggers: [{ window: "turn-begins", matchEvent: { side: "runner" }, effect: { kind: "addVirusCounterToSelf", amount: 1 } }],
  abilities: [
    {
      cost: { clicks: 1, trashSelf: true },
      text: "Gain 2 credits for each hosted virus counter",
      effect: { kind: "gainCreditsPerSelfVirusCounter", side: "runner", perCounter: 2 },
    },
  ],
};

export default fermenter;
