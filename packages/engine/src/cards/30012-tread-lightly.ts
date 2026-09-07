import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/** Tread Lightly (Event - Run). Printed text: "Run any server. During that run, the rez cost of each piece of ice is increased by 3 credits." */
const treadLightly: CardScript = {
  code: asCardCode("30012"),
  onPlay: { kind: "runEffect", servers: "any", rezCostModifier: 3 },
};

export default treadLightly;
