import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/** Anoetic Void (Upgrade, cost 0, trash 1). Printed text: "Whenever the Runner approaches this server, you may pay 2 credit and trash 2 cards from HQ. If you do, end the run." Fires once the Runner is past all of the server's ice. */
const anoeticVoid: CardScript = {
  code: asCardCode("30050"),
  triggers: [
    {
      window: "approached-server",
      effect: {
        kind: "ifThen",
        condition: { kind: "selfServerIsRunTarget" },
        then: { kind: "corpMayPayAndTrashHQToEndRun", credits: 2, trashCount: 2 },
      },
    },
  ],
};

export default anoeticVoid;
