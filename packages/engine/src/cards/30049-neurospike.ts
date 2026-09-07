import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/** Neurospike (Operation - Gray Ops). Printed text: "Do X net damage, where X is equal to the sum of the printed agenda points on agendas you scored this turn." */
const neurospike: CardScript = {
  code: asCardCode("30049"),
  onPlay: { kind: "netDamageEqualToAgendaPointsScoredThisTurn" },
};

export default neurospike;
