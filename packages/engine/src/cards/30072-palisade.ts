import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Palisade (Barrier). Printed text: "While this ice is protecting a remote
 * server, it gets +2 strength. Subroutine End the run."
 *
 * PARTIAL SCRIPT (M4): only the subroutine is implemented. The conditional
 * +2-strength-while-protecting-a-remote static is explicitly an M5 capability
 * (spec §7.3 "Ice strength modification, conditional on server" — Palisade is
 * the example card listed there) since it needs the static-effects layer
 * that M5 builds. Finish this file there; don't mark it done in
 * docs/CARD_STATUS.md until the static is in.
 */
const palisade: CardScript = {
  code: asCardCode("30072"),
  subroutines: [{ text: "End the run.", effect: { kind: "endTheRun" } }],
};

export default palisade;
