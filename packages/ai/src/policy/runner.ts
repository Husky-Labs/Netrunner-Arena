import { getCardScript, view, type Action, type GameState, type RngState, type ServerId } from "@netrunner/engine";
import { chooseAction as genericChooseAction, type Difficulty } from "../bot.js";

/**
 * Runner policy (spec §9.3): one explicit hard gate on top of the generic
 * 1-ply evaluator — never run into a server whose already-rezzed ice
 * carries known lethal damage. "Do not run into ice it cannot break when
 * the known subroutines are lethal ... this is a hard gate, not a weight"
 * (spec). Everything else in the §9.3 sketch (run valuation by expected
 * agenda density, trashing assets by value) is either emergent from the
 * weighted evaluator or the natural result of 1-ply lookahead over the
 * actual legal actions (e.g. the pay-to-trash prompt is just another
 * scored candidate — see bot.ts), not a separate rule here.
 */

/**
 * Sums the damage from every already-rezzed ice's subroutines on a server,
 * assuming worst case (nothing gets broken) — "flatline check first,
 * always" (spec), rather than trying to prove a subroutine is specifically
 * unbreakable by the Runner's current rig. Unrezzed ice contributes
 * nothing: its subroutines are unknown, not "known... lethal" (spec's own
 * wording) — matching what a human Runner could actually reason about, and
 * reading only from the Runner's own redacted `view` (rezzed ice and its
 * counters are public information either way, but routing through `view`
 * here keeps the "never read a raw GameState field for scoring" discipline
 * uniform across the whole AI package rather than case-by-case).
 */
export function knownLethalDamage(state: GameState, serverId: ServerId): number {
  const runnerView = view(state, "runner");
  const server = runnerView.corp.servers[serverId];
  if (!server) return 0;
  let total = 0;
  for (const iceId of server.ice) {
    const card = runnerView.cards[iceId];
    if (!card?.rezzed || !card.code) continue;
    const subroutines = getCardScript(card.code)?.subroutines ?? [];
    for (const sub of subroutines) {
      if (sub.effect.kind === "netDamage" || sub.effect.kind === "meatDamage") total += sub.effect.amount;
      if (sub.effect.kind === "netDamagePerSelfAdvancementCounter") total += sub.effect.base + card.counters.advancement;
    }
  }
  return total;
}

export function chooseRunnerAction(
  state: GameState,
  actions: readonly Action[],
  difficulty: Difficulty,
  botRng: RngState
): { action: Action; botRng: RngState } {
  const gripSize = view(state, "runner").runner.grip.length;

  const safeActions = actions.filter((a) => {
    if (a.type !== "run") return true;
    return knownLethalDamage(state, a.serverId) < gripSize;
  });
  const candidates = safeActions.length > 0 ? safeActions : actions;
  return genericChooseAction(state, "runner", candidates, difficulty, botRng);
}
