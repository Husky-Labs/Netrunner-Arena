import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Tranquilizer (Virus - Trojan program). Printed text: "Install only on a
 * piece of ice. (If the host ice is uninstalled, this program is trashed.)
 * When you install this program and when your turn begins, place 1 virus
 * counter on this program. Then, if there are 3 or more hosted virus
 * counters, derez host ice."
 */
const derezIfThreeVirus = {
  kind: "ifThen" as const,
  condition: { kind: "selfVirusCounterAtLeast" as const, amount: 3 },
  then: { kind: "derezHostIce" as const },
};

const tranquilizer: CardScript = {
  code: asCardCode("30017"),
  onInstall: { kind: "sequence", effects: [{ kind: "addVirusCounterToSelf", amount: 1 }, derezIfThreeVirus] },
  triggers: [
    {
      window: "turn-begins",
      matchEvent: { side: "runner" },
      effect: { kind: "sequence", effects: [{ kind: "addVirusCounterToSelf", amount: 1 }, derezIfThreeVirus] },
    },
  ],
};

export default tranquilizer;
