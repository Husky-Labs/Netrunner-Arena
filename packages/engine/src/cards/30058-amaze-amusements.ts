import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * AMAZE Amusements (Upgrade, cost 1, trash 3). Printed text: "Persistent
 * -> Whenever a run on this server ends, if the Runner stole any agendas
 * during that run, give the Runner 2 tags. (If the Runner trashes this
 * card while accessing it, this ability still applies for the remainder
 * of this run.)"
 *
 * Simplification: "Persistent" (the ability still firing even if this
 * card itself is trashed mid-access during the run) is not modeled — the
 * trigger only fires if AMAZE Amusements is still installed and rezzed
 * when the run ends, per the engine's normal active-card rules (spec
 * §6.6/CR §4.3.5). This only differs from the printed text in the narrow
 * case where the Runner deliberately trashes this exact card while
 * accessing it mid-run; see docs/RULES_QUESTIONS.md.
 */
const amazeAmusements: CardScript = {
  code: asCardCode("30058"),
  triggers: [
    {
      window: "run-complete",
      matchEvent: { stoleAgenda: true },
      effect: { kind: "ifThen", condition: { kind: "selfServerEqualsEventServer" }, then: { kind: "giveTag", amount: 2 } },
    },
  ],
};

export default amazeAmusements;
