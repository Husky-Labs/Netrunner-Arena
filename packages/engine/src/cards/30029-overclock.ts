import { asCardCode } from "@netrunner/data";
import type { CardScript } from "./types.js";

/**
 * Overclock (Event - Run, cost 1). Printed text: "Place 5 credits on this
 * event, then run any server. You can spend hosted credits during that
 * run."
 *
 * Simplification: "hosted, spendable only during this run, then lost"
 * credits aren't modeled — the engine's cost-payment path (rez, breaker
 * abilities, ...) only ever draws from `runner.credits` (the same
 * simplification already made for the Runner's bad-publicity fund; see
 * docs/RULES_QUESTIONS.md). This just grants 5 ordinary credits, which are
 * strictly more flexible for the Runner (spendable any time, not just
 * during this run) rather than less — never produces an illegal state,
 * just a more generous one than printed.
 */
const overclock: CardScript = {
  code: asCardCode("30029"),
  onPlay: { kind: "sequence", effects: [{ kind: "gainCredits", side: "runner", amount: 5 }, { kind: "runEffect", servers: "any" }] },
};

export default overclock;
