import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/** Zahya Sadeghi: Versatile Smuggler (Identity - Cyborg). Printed text: "Once per turn -> When a run on HQ or R&D ends, you may gain 1 credit for each time you accessed a card during that run." "May [costless, beneficial]" always happens (see docs/RULES_QUESTIONS.md) — except on a run that accessed nothing, where gaining 0 would only waste the once-per-turn. */
const zahyaSadeghi: CardScript = {
  code: asCardCode("30010"),
  triggers: [
    {
      window: "run-complete",
      matchEvent: { serverId: ["hq", "rd"] },
      condition: { kind: "eventAccessCountAtLeast", amount: 1 },
      once: "turn",
      effect: { kind: "gainCreditsEqualToEventAccessCount", side: "runner" },
    },
  ],
};

export default zahyaSadeghi;
