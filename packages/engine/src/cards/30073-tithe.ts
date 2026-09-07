import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/** Tithe (Sentry). Printed text: "Subroutine Do 1 net damage. Subroutine Gain 1 credit." */
const tithe: CardScript = {
  code: asCardCode("30073"),
  subroutines: [
    { text: "Do 1 net damage.", effect: { kind: "netDamage", amount: 1 } },
    { text: "Gain 1 credit.", effect: { kind: "gainCredits", side: "corp", amount: 1 } },
  ],
};

export default tithe;
