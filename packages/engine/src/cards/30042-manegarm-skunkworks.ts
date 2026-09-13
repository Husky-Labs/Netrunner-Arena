import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/** Manegarm Skunkworks (Upgrade, cost 2, trash 3). Printed text: "Whenever the Runner approaches this server, end the run unless they either spend [click][click] or pay 5 credit." Fires once the Runner is past all of the server's ice. */
const manegarmSkunkworks: CardScript = {
  code: asCardCode("30042"),
  triggers: [
    {
      window: "approached-server",
      effect: {
        kind: "ifThen",
        condition: { kind: "selfServerIsRunTarget" },
        then: { kind: "endRunUnlessRunnerPaysClicksOrCredits", clicks: 2, credits: 5 },
      },
    },
  ],
};

export default manegarmSkunkworks;
