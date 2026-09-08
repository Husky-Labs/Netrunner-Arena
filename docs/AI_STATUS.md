# AI status (M6)

`packages/ai` implements the spec §9 heuristic bot: a weighted-sum evaluator
(`src/eval.ts`) reading only `PlayerView` (never raw `GameState`), 1-ply
lookahead via `apply()` on the bot's own candidate actions (`src/bot.ts`),
per-side tactical gates (`src/policy/{corp,runner}.ts`), a Web Worker entry
point (`src/worker.ts`) for M7 to load, and a bot-vs-bot CLI harness
(`src/sim.ts`, wired into CI as a 200-game smoke run).

## Met

- **Zero crashes, zero illegal actions.** Every sim run performed during
  development (10, 50, and 200-game samples, multiple seeds) has been clean.
  Spec §9.1: "a bot returning an illegal action is a crash, not a warning" —
  satisfied.
- **No-cheat invariance**, spec's explicit hard requirement: `packages/ai/test/noCheat.test.ts`
  mutates the acting side's hidden zones (Runner grip/stack when Corp
  decides, Corp HQ/R&D when Runner decides) and asserts the bot's chosen
  action is unchanged, because the evaluator only ever sees `view()` output.
- Difficulty tiers (easy/normal/hard), the 2-second hard-cap-then-fallback,
  and a separate seeded bot RNG for tie-breaking are all implemented per
  spec §9.1/§9.4.

## Not met: Normal-vs-Normal balance

Spec §9.5's exit test: "500 bot-vs-bot games: 0 crashes, 0 illegal actions,
games end in < 40 turns, neither side above ~70% win rate at Normal."

Current measured state (200 games, seed 1, Normal/Normal):

```
Average game length: 66.7 turns
Win rate — Corp: 10.0%, Runner: 90.0%
Win conditions: {"agenda": 20, "decked-out": 180}
```

Both the turn-length and win-rate targets are missed.

**Root cause, confirmed by direct measurement, not just inferred from
outcomes:** the Runner bot essentially never runs. A 10-seed, 20,000-
decision-cap trace (`run count` instrumented directly on the chosen
actions) found **zero `run` actions chosen by the Runner AI at Normal, in
any of the 10 games** — every game is decided by the Corp either scoring
out or decking itself out via its own mandatory draws, with the Runner
never once applying run pressure. Comparing the evaluator's score for every
legal Runner action at an early decision point makes the mechanism exact:

```
{"type":"click-draw"}          -> score 41.2   (highest)
{"type":"click-credit"}        -> score 36.8
{"type":"run","serverId":"rd"} -> score 36.2   (and identical for every other server)
```

`click-draw` wins because `runnerGripSafety` (weight 5) rewards grip size
*immediately and directly* in the same 1-ply view, while a `run` action's
entire payoff — stealing an agenda, denying Corp tempo — lands several
steps later (initiation → approach → encounter → breach → access), fully
outside what a 1-ply lookahead can see. The evaluator has no "expected
value of running" term (e.g. an estimate of agenda density remaining in
R&D) to counterbalance that invisibility, so running always looks like a
worse version of drawing or credit-clicking and is never chosen at Normal.
This is a materially more precise diagnosis than earlier working notes in
this file assumed (that Corp exposure-risk blindness was the primary
driver) — that effect is real but secondary to the Runner simply not
engaging at all.

The most promising next lever for anyone picking this back up is almost
certainly adding a positive, run-shaped term to `runnerFeatures()` in
`eval.ts` — even a crude "unaccessed cards remaining in Corp's servers,
weighted by estimated agenda density" term would likely be enough to make
running competitive with drawing at Normal, without needing a deeper
search. This was not attempted in this session (time constraints; the
finding itself only emerged while manually testing the UI, after the
two tuning iterations below were already done and documented).

Two tuning iterations were tried and measured against the sim harness
before this finding:

1. Rebalancing `WEIGHTS` in `eval.ts` (raised ice/advancement weights,
   lowered the naive "cards in HQ" weight that was rewarding the Corp for
   hoarding cards instead of building a board) improved Corp's win rate
   from ~0% (deck-out in ~19 turns) to a stable ~14% (avg ~64 turns) over
   several samples.
2. Relaxing the Corp's `isUnprotectedAgendaInstall` policy gate in
   `policy/corp.ts` (from "veto unless it can be scored this turn" to "veto
   only a fully naked install with zero clicks left") was tried on the
   hypothesis that the strict gate was over-conservative. Measured result:
   *worse*, not better (14% → 8% Corp win rate over 50 games, same seed) —
   the 1-ply evaluator can't compensate for the extra risk it's being asked
   to take, so the change was reverted. That gate's doc comment records the
   measurement so the same idea isn't retried blind.
3. Fixed a rules bug (found while manually testing Luminal Transubstantiation,
   `docs/CARD_STATUS.md` code 30036): `canScore`/`applyScore` in
   `packages/engine/src/actions/rezScore.ts` never checked or deducted
   `corp.clicks`, so the Corp could score unlimited agendas per turn for
   free instead of paying the 1-click cost CR §5.4.2 requires (the same as
   click-credit/click-draw/click-install/click-advance). Re-measured after
   the fix, same seed/game-count as the "Met" section's baseline above:
   200 games, seed 1, Normal/Normal, **before** fix: 10.0% Corp win rate /
   67.6 avg turns; **after** fix: 10.5% Corp win rate / 67.7 avg turns. The
   difference is within run-to-run noise — free scoring was not a
   meaningful driver of Corp's win rate or pacing, so this rules out one
   hypothesis but doesn't change the diagnosis below. (The bug is still
   worth having fixed on rules-correctness grounds independent of AI
   balance.)

Per the spec's own framing ("Weights... tunable and testable," "if Hard
isn't hard enough, that's a tuning task"), this is logged as a known,
open-ended gap rather than silently claimed as done. The `sim` harness
(`pnpm sim --games <N> --seed <N> --corp <difficulty> --runner <difficulty>`)
is the tool for anyone picking this back up — closing the gap further would
most likely need either a 2-ply search for the Corp (simulating the
Runner's best reply before scoring a candidate install) or an explicit
"servers currently worth protecting" planning pass, neither of which was
attempted here given the session's time constraints and the decision to
move on to M7 (UI) with a working, honest baseline.

## Not yet implemented

- Hard-difficulty bluffing/trap-card awareness (spec §9.3's "Hard" sketch).
- A 2-ply or deeper search for either side.
