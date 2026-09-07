import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/** Jailbreak (Event - Run, cost 0). Printed text: "Run HQ or R&D. If successful, draw 1 card and when you breach the attacked server, access 1 additional card." */
const jailbreak: CardScript = {
  code: asCardCode("30028"),
  onPlay: {
    kind: "runEffect",
    servers: "hqOrRd",
    accessBonus: 1,
    onSuccess: { kind: "drawCards", side: "runner", amount: 1 },
  },
};

export default jailbreak;
