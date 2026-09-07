import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/** Sure Gamble (Event). Printed text: "Gain 9 credits." */
const sureGamble: CardScript = {
  code: asCardCode("30030"),
  onPlay: { kind: "gainCredits", side: "runner", amount: 9 },
};

export default sureGamble;
