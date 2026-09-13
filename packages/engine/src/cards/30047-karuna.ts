import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Karunā (Sentry - AP). Printed text: "Subroutine Do 2 net damage. The
 * Runner may jack out. Subroutine Do 2 net damage."
 *
 * After the first subroutine's damage the Runner chooses to jack out or stay;
 * staying resolves the second subroutine (phases/run.ts resumes subroutines
 * after a choice).
 */
const karuna: CardScript = {
  code: asCardCode("30047"),
  subroutines: [
    {
      text: "Do 2 net damage. The Runner may jack out.",
      effect: {
        kind: "sequence",
        effects: [
          { kind: "netDamage", amount: 2 },
          {
            kind: "choice",
            side: "runner",
            options: [
              { id: "jack-out", label: "Jack out", effect: { kind: "jackOut" } },
              { id: "stay", label: "Stay in the run", effect: { kind: "sequence", effects: [] } },
            ],
          },
        ],
      },
    },
    { text: "Do 2 net damage.", effect: { kind: "netDamage", amount: 2 } },
  ],
};

export default karuna;
