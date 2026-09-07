import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/** T400 Memory Diamond (Hardware). Printed text: "+1 mu You get +1 maximum hand size." */
const t400MemoryDiamond: CardScript = {
  code: asCardCode("30031"),
  onInstall: {
    kind: "sequence",
    effects: [
      { kind: "modifyMaxMemoryUnits", amount: 1 },
      { kind: "modifyMaxHandSize", side: "runner", amount: 1 },
    ],
  },
};

export default t400MemoryDiamond;
