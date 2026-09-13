import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Conduit (Program - Virus). Printed text: "Whenever a successful run on
 * R&D ends, you may place 1 virus counter on this program. Click: Run
 * R&D. If successful, access X additional cards when you breach R&D. X is
 * equal to the number of hosted virus counters."
 *
 * The virus-counter gain is a "may [beneficial, costless]" — always
 * happens (see docs/RULES_QUESTIONS.md), for any successful R&D run, not
 * only ones Conduit itself initiated.
 */
const conduit: CardScript = {
  code: asCardCode("30024"),
  triggers: [{ window: "run-complete", matchEvent: { serverId: "rd", successful: true }, effect: { kind: "addVirusCounterToSelf", amount: 1 } }],
  abilities: [{ cost: { clicks: 1 }, text: "Run R&D", effect: { kind: "runEffect", servers: { fixed: "rd" }, accessBonus: "selfVirusCounters" } }],
};

export default conduit;
