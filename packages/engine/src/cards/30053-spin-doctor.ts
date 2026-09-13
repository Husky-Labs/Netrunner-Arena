import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/** Spin Doctor (Asset - Character, cost 0, trash 2). Printed text: "When you rez this asset, draw 2 cards. Remove this asset from the game: Shuffle up to 2 cards from Archives into R&D." The Corp chooses up to 2 cards. */
const spinDoctor: CardScript = {
  code: asCardCode("30053"),
  triggers: [{ window: "rezzed", matchEvent: { cardId: "$self" }, effect: { kind: "drawCards", side: "corp", amount: 2 } }],
  abilities: [
    {
      cost: { removeSelfFromGame: true },
      text: "Shuffle up to 2 cards from Archives into R&D",
      effect: {
        kind: "chooseCards",
        side: "corp",
        pool: { zone: "archives" },
        action: { kind: "moveToRD" },
        count: 2,
        optional: true,
        text: "Spin Doctor: shuffle up to 2 cards from Archives into R&D",
        afterwards: { kind: "shuffleRD" },
      },
    },
  ],
};

export default spinDoctor;
