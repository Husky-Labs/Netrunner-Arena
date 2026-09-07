import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Verbal Plasticity (Resource). Printed text: "The first time each turn you
 * take the basic action to draw 1 card, instead draw 2 cards." Modeled as a
 * once-per-turn trigger on the click-draw basic action that draws 1 *more*
 * card — mechanically identical to "instead draw 2" since the base action
 * already drew 1.
 */
const verbalPlasticity: CardScript = {
  code: asCardCode("30034"),
  triggers: [
    { window: "clicked-draw", side: "runner", matchEvent: { side: "runner" }, once: "turn", effect: { kind: "drawCards", side: "runner", amount: 1 } },
  ],
};

export default verbalPlasticity;
