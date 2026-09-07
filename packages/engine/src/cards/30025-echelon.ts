import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/** Echelon (Icebreaker - Killer). Printed text: "This program gets +1 strength for each installed icebreaker (including this one). Interface -> 1 credit: Break 1 sentry subroutine. 3 credits: +2 strength." */
const echelon: CardScript = {
  code: asCardCode("30025"),
  breakerStrengthPerInstalledIcebreaker: 1,
  breakAbilities: [{ cost: { credits: 1 }, subtypeFilter: ["Sentry"], maxSubs: 1 }],
  pumpAbilities: [{ cost: { credits: 3 }, strengthBoost: 2 }],
};

export default echelon;
