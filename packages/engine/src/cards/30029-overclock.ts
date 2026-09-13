import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Overclock (Event - Run, cost 1). Printed text: "Place 5 credits on this
 * event, then run any server. You can spend hosted credits during that
 * run."
 *
 * The event is trashed as soon as it resolves, so the 5 credits go on the
 * run itself (`RunState.runCredits`) once the Runner picks a server. Runner
 * costs during that run spend them before the credit pool, and whatever is
 * left is lost when the run ends.
 */
const overclock: CardScript = {
  code: asCardCode("30029"),
  onPlay: { kind: "runEffect", servers: "any", runCredits: 5 },
};

export default overclock;
