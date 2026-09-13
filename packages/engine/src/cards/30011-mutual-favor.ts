import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/** Mutual Favor (Event, cost 0). Printed text: "Search your stack for 1 icebreaker and reveal it. (Shuffle your stack after searching it.) If you made a successful run this turn, you may install that program. If you do not, add it to your grip." The Runner picks the icebreaker, then whether to install it (paying its install cost) or take it into the grip. */
const mutualFavor: CardScript = {
  code: asCardCode("30011"),
  onPlay: { kind: "searchStackForIcebreaker" },
};

export default mutualFavor;
