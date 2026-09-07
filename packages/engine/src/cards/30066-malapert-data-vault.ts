import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/** Malapert Data Vault (Upgrade, cost 1, trash 4). Printed text: "Whenever you score an agenda from the root of this server, you may search R&D for 1 non-agenda card and reveal it. (Shuffle R&D after searching it.) Add that card to HQ." */
const malapertDataVault: CardScript = {
  code: asCardCode("30066"),
  triggers: [
    {
      window: "scored",
      side: "corp",
      effect: { kind: "ifThen", condition: { kind: "selfServerEqualsEventServer" }, then: { kind: "searchRDForNonAgendaToHQ" } },
    },
  ],
};

export default malapertDataVault;
