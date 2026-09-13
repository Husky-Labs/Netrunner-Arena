import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Urtica Cipher (Asset). Printed text: "You can advance this asset. When
 * the Runner accesses this asset while it is installed, do 2 net damage
 * plus 1 net damage for each hosted advancement counter."
 *
 * "You can advance this asset" is opted into via `canBeAdvanced` (CR
 * §5.2.6f: only agendas are advanceable by default — see actions/misc.ts's
 * `canAdvance`). Accessing it from HQ, R&D or Archives does nothing.
 */
const urticaCipher: CardScript = {
  code: asCardCode("30045"),
  canBeAdvanced: true,
  onAccess: { kind: "netDamagePerSelfAdvancementCounter", base: 2 },
  onAccessOnlyWhileInstalled: true,
};

export default urticaCipher;
