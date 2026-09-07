import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/** Government Subsidy (Operation). Printed text: "Gain 15 credits." */
const governmentSubsidy: CardScript = {
  code: asCardCode("30064"),
  onPlay: { kind: "gainCredits", side: "corp", amount: 15 },
};

export default governmentSubsidy;
