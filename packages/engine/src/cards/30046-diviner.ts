import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Diviner (Code Gate - AP). Printed text: "Subroutine Do 1 net damage. If
 * you trash a card this way with a printed play or install cost that is an
 * odd number, end the run. (0 is not odd.)"
 *
 * Net damage trashes at random from the grip (CR §10.4), so "the card
 * trashed this way" is whichever one the RNG picked — not knowable ahead
 * of resolution from card-script data alone. `netDamageThenEndRunIfOddCost`
 * inspects the actually-trashed card(s) after the fact.
 */
const diviner: CardScript = {
  code: asCardCode("30046"),
  subroutines: [
    {
      text: "Do 1 net damage. If you trash a card this way with a printed play or install cost that is an odd number, end the run.",
      effect: { kind: "netDamageThenEndRunIfOddCost", amount: 1 },
    },
  ],
};

export default diviner;
