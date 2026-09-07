import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Urtica Cipher (Asset). Printed text: "You can advance this asset. When
 * the Runner accesses this asset while it is installed, do 2 net damage
 * plus 1 net damage for each hosted advancement counter."
 *
 * "You can advance this asset" just means the basic click-advance action
 * accepts it as a target — already true for any installed Corp card (spec
 * §5.1/misc.ts's canAdvance isn't type-restricted), so no script needed
 * for that part.
 */
const urticaCipher: CardScript = {
  code: asCardCode("30045"),
  onAccess: { kind: "netDamagePerSelfAdvancementCounter", base: 2 },
};

export default urticaCipher;
