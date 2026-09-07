import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Cookbook (Resource). Printed text: "Whenever you install a virus
 * program, you may place 1 virus counter on it." Always places it (see
 * docs/RULES_QUESTIONS.md — costless "may" always happens); a no-op if the
 * installed card isn't actually a Virus (checked in
 * effects/resolve.ts's addVirusCounterToEventCard).
 */
const cookbook: CardScript = {
  code: asCardCode("30009"),
  triggers: [{ window: "installed", matchEvent: { side: "runner" }, effect: { kind: "addVirusCounterToEventCard", amount: 1 } }],
};

export default cookbook;
