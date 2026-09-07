import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/** DZMZ Optimizer (Hardware). Printed text: "+1 mu The first program you install each turn costs 1 credit less to install." */
const dzmzOptimizer: CardScript = {
  code: asCardCode("30022"),
  onInstall: { kind: "modifyMaxMemoryUnits", amount: 1 },
  providesInstallDiscount: { cardTypes: ["program"], amount: 1 },
};

export default dzmzOptimizer;
