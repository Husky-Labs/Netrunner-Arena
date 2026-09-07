import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/** Palisade (Barrier). Printed text: "While this ice is protecting a remote server, it gets +2 strength. Subroutine End the run." */
const palisade: CardScript = {
  code: asCardCode("30072"),
  strengthModifier: { condition: { kind: "selfProtectingRemote" }, amount: 2 },
  subroutines: [{ text: "End the run.", effect: { kind: "endTheRun" } }],
};

export default palisade;
