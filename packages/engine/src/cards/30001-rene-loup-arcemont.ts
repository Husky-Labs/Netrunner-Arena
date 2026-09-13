import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * René "Loup" Arcemont: Party Animal (Identity). Printed text: "The first
 * time each turn you trash a card you are accessing, gain 1 credit and
 * draw 1 card."
 *
 * `whileAccessing` is only set on the `trashed` events a breach emits, so
 * the Runner trashing their own cards (Fermenter, Mayfly) and the Corp's
 * "trash 1 resource" basic action don't count.
 */
const rene: CardScript = {
  code: asCardCode("30001"),
  triggers: [
    {
      window: "trashed",
      side: "runner",
      once: "turn",
      matchEvent: { by: "runner", whileAccessing: true },
      effect: {
        kind: "sequence",
        effects: [
          { kind: "gainCredits", side: "runner", amount: 1 },
          { kind: "drawCards", side: "runner", amount: 1 },
        ],
      },
    },
  ],
};

export default rene;
