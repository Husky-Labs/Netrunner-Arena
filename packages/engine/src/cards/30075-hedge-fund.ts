import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/** Hedge Fund (Operation). Printed text: "Gain 9 credits." */
const hedgeFund: CardScript = {
  code: asCardCode("30075"),
  onPlay: { kind: "gainCredits", side: "corp", amount: 9 },
};

export default hedgeFund;
