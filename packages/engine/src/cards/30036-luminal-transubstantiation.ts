import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Luminal Transubstantiation (Agenda). Printed text: "When you score this
 * agenda, gain click click click. You cannot score agendas for the
 * remainder of the turn. Limit 1 per deck."
 *
 * "Limit 1 per deck" is a deckbuilding constraint (spec §5.5), not a
 * runtime rule — not enforced here (no deckbuilder exists yet, spec §11).
 */
const luminalTransubstantiation: CardScript = {
  code: asCardCode("30036"),
  triggers: [
    {
      window: "scored",
      side: "corp",
      matchEvent: { cardId: "$self" },
      effect: { kind: "sequence", effects: [{ kind: "gainClicks", side: "corp", amount: 3 }, { kind: "lockScoringThisTurn" }] },
    },
  ],
};

export default luminalTransubstantiation;
