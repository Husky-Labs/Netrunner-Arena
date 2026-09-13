import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * AMAZE Amusements (Upgrade, cost 1, trash 3). Printed text: "Persistent
 * -> Whenever a run on this server ends, if the Runner stole any agendas
 * during that run, give the Runner 2 tags. (If the Runner trashes this
 * card while accessing it, this ability still applies for the remainder
 * of this run.)"
 *
 * `persistsIfTrashed` models "Persistent": if the Runner trashes this card
 * while accessing it mid-run, `effects/triggers.ts`'s
 * `recordPersistentTriggers` (called from phases/breach.ts at trash time)
 * snapshots this trigger onto the run so it still fires when the run ends,
 * even though the card is no longer installed/rezzed by then — see
 * docs/RULES_QUESTIONS.md.
 */
const amazeAmusements: CardScript = {
  code: asCardCode("30058"),
  triggers: [
    {
      window: "run-complete",
      matchEvent: { stoleAgenda: true },
      effect: { kind: "ifThen", condition: { kind: "selfServerEqualsEventServer" }, then: { kind: "giveTag", amount: 2 } },
      persistsIfTrashed: true,
    },
  ],
};

export default amazeAmusements;
