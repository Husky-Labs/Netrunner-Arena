import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/** Docklands Pass (Hardware). Printed text: "The first time each turn you breach HQ, access 1 additional card." */
const docklandsPass: CardScript = {
  code: asCardCode("30013"),
  accessBonus: { server: "hq", amount: 1 },
};

export default docklandsPass;
