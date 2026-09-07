import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/** Public Trail (Operation - Gray Ops, cost 4). Printed text: "Play only if the Runner made a successful run during their last turn. Give the Runner 1 tag unless they pay 8 credit." */
const publicTrail: CardScript = {
  code: asCardCode("30057"),
  playCondition: { kind: "madeSuccessfulRunLastTurn" },
  onPlay: { kind: "giveTagUnlessRunnerPays", tagAmount: 1, credits: 8 },
};

export default publicTrail;
