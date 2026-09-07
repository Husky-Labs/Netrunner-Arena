import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Luminal Transubstantiation (Agenda). Printed text: "When you score this
 * agenda, gain click click click. You cannot score agendas for the
 * remainder of the turn. Limit 1 per deck."
 *
 * PARTIAL SCRIPT: only the click gain is implemented. The "cannot score
 * another agenda this turn" lock (spec §7.3 "Scoring restrictions" — this
 * card is the example listed there) needs a per-turn restriction flag on
 * CorpState that `canScore` checks; not built yet. "Limit 1 per deck" is a
 * deckbuilding constraint (§5.5), not a runtime rule. Don't mark this card
 * done in docs/CARD_STATUS.md until the lock is in.
 */
const luminalTransubstantiation: CardScript = {
  code: asCardCode("30036"),
  triggers: [
    {
      window: "scored",
      side: "corp",
      matchEvent: { cardId: "$self" },
      effect: { kind: "gainClicks", side: "corp", amount: 3 },
    },
  ],
};

export default luminalTransubstantiation;
