import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * René "Loup" Arcemont: Party Animal (Identity). Printed text: "The first
 * time each turn you trash a card you are accessing, gain 1 credit and
 * draw 1 card."
 *
 * `matchEvent: { by: "runner" }` distinguishes "you trash a card [during
 * access]" from the Corp's unrelated "trash 1 resource" basic action, which
 * emits the same `trashed` event kind with `by: "corp"` instead.
 */
const rene: CardScript = {
  code: asCardCode("30001"),
  triggers: [
    {
      window: "trashed",
      side: "runner",
      once: "turn",
      matchEvent: { by: "runner" },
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
