import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Karunā (Sentry - AP). Printed text: "Subroutine Do 2 net damage. The
 * Runner may jack out. Subroutine Do 2 net damage."
 *
 * Simplification: the extra jack-out window *between this ice's own two
 * subroutines* (letting the Runner bail after only 2 damage instead of 4)
 * isn't modeled — it would need the engine's choice-pause mechanism to
 * resume resolving a LATER subroutine after an earlier one's choice, which
 * isn't built yet (see the note in actions/promptResolve.ts). Both
 * subroutines just resolve in sequence; the Runner's normal jack-out
 * during Movement afterward is unaffected. Under-offers a Runner option
 * rather than risk skipping the second subroutine — the conservative
 * direction per spec §0.5.
 */
const karuna: CardScript = {
  code: asCardCode("30047"),
  subroutines: [
    { text: "Do 2 net damage. The Runner may jack out.", effect: { kind: "netDamage", amount: 2 } },
    { text: "Do 2 net damage.", effect: { kind: "netDamage", amount: 2 } },
  ],
};

export default karuna;
