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
- **Games end in under 40 turns** (spec §9.5), since the 2026-09-13 changes
  below.

## Not met: Normal-vs-Normal balance

Spec §9.5's exit test: "500 bot-vs-bot games: 0 crashes, 0 illegal actions,
games end in < 40 turns, neither side above ~70% win rate at Normal."

Current measured state (200 games, seed 1, Normal/Normal, 2026-09-13, after
Ansel 1.0 and Brân 1.0's install subroutines were implemented):

```
Average game length: 22.7 turns
Win rate — Corp: 20.5%, Runner: 79.5%
Win conditions: {"flatline": 40, "agenda": 156, "decked-out": 4}
```

The same run on main just before that change gave 22.3 turns, Corp 22.5% /
Runner 77.5% (`{"flatline": 43, "agenda": 154, "decked-out": 3}`). The
2-point gap is 4 games of 200, within noise. The length target is met; the
Runner is over the ~70% ceiling.

Overclock's credits now belong to the run it starts (issue #5), not the
Runner's pool. `eval.ts` values only `runner.credits`, so they never count
as lasting credits (`test/eval.test.ts`). The same 200-game run after that
change gave identical numbers: 0 crashes, 0 illegal actions, 22.7 turns,
Corp 20.5% / Runner 79.5%, `{"flatline": 40, "agenda": 156, "decked-out":
4}`. The 1-ply Runner used to see playing Overclock as +4 credits; it now
sees a click and a credit spent with nothing it can measure, since the run's
payoff lands after the server choice, out of its lookahead.

Now that those subroutines do something, `policy/runner.ts` can't rank
breaks by whether a subroutine has any effect. `brokenSubroutineWeight`
counts a subroutine that ends the run as 2 and any other as 1, so Brân
1.0's self-break still goes to an end-the-run before its install.

### Installing over cards in a server (issue #6)

The Corp may trash cards in a server as it installs there (CR §8.5.6; see
docs/RULES_QUESTIONS.md). `policy/corp.ts`:

- answers the install's trash prompt with "Done". Trashing ice lowers an
  ice install cost by a credit but loses an installed ice, which the
  evaluator values more, and nothing else is gained by trashing.
- won't install an agenda or asset over one worth keeping: an agenda, a
  card with advancement counters, or a rezzed card. The evaluator can't see
  that loss, since the root still holds a card. This covers Ansel 1.0's
  install destinations too.
- scores an install that stops at the trash prompt as if finished with
  "Done" (a `ScoreBonus`), so ice installed over other ice still shows its
  cost instead of looking free.

100 games, seed 1, Normal/Normal, before and after:

```
Before: 21.4 turns, Corp 18.0% / Runner 82.0%, {"flatline":17,"agenda":82,"decked-out":1}
After:  21.3 turns, Corp 18.0% / Runner 82.0%, {"flatline":17,"agenda":82,"decked-out":1}
```

0 crashes and 0 illegal actions in both. The results don't move because
the bots use the new rules conservatively. In those 100 games the Corp
installed 722 times, 308 of them into a server that already held cards.
It answered all 310 trash prompts (2 from Ansel 1.0) with "Done" and never
installed an agenda or asset over another.

### What changed on 2026-09-13

Before, the measured state was 66.7 turns, Corp 10% / Runner 90%, and 180
of 200 games ended with the Corp decking itself. Two things caused it:

- **The Runner bot never ran.** A trace of the actions it chose found zero
  `run` actions in 10 games. A run's payoff (stealing an agenda) lands
  several decisions after its click is spent, out of a 1-ply lookahead's
  sight, while `click-draw` scored better at once (`runnerGripSafety`).
- **The Corp bot mostly clicked for credits** — partly because the engine
  charged a card's rez cost to install it (fixed in the same QA pass; see
  docs/RULES_QUESTIONS.md), so every install looked expensive.

Changes:

1. `policy/runner.ts` adds a run-shaped term through a new `ScoreBonus` hook
   on `bot.ts`'s `chooseAction`:
   - `runValue` for starting a run: the agendas a breach would likely find
     (judged from the Runner's view: an unrezzed card in a remote, more so
     once advanced; about 0.2 of an agenda in HQ or R&D; faceup agendas in
     Archives), times the chance of getting past the ice (unrezzed ice 0.5,
     rezzed ice the Runner can probably break 0.85, otherwise 0.15), with a
     small cost for bouncing. A server already run this turn is discounted.
   - `midRunBonus` during a run: a decision that keeps the run alive is worth
     most of what the run was after; one that completes it successfully is
     worth a little. A strength boost only counts while a breaker that fits
     the ice is still too weak. Without this the bot let every subroutine
     fire rather than pay to break it, and jacking out tied with going in.
2. `eval.ts` gives the Runner `runnerIcebreakerType` (12 per kind of ice its
   breakers cover) and `runnerInstalledProgramOrHardware` (1.5). With 5
   instead of 12 the Runner won 78% rather than 74%-83% (60-game samples)
   but installed a program about once every three games, so from the Corp
   seat a human would almost never see ice broken. 12 was kept for that.
3. `policy/corp.ts` rezzes an upgrade with an `approached-server` trigger
   (Manegarm Skunkworks, Anoetic Void) as the Runner approaches its server —
   to the evaluator the rez is only spent credits.

A trace of 8 games after the changes: 235 Runner runs (188 successful), 27
agendas stolen, 12 programs installed, 22 subroutines broken; the Corp
installed 45 ice and 10 agendas but scored only 2.

### What's left

The Corp now loses mostly to steals and wins mostly by flatlines (the
Runner running into damage it can't see coming). It advances and installs
but rarely scores: the Runner's constant pressure on remotes finds agendas
before they're scored, and the Corp's 1-ply evaluator can't see that. The
most promising levers are a 2-ply search for the Corp (simulating the
Runner's best reply before scoring a candidate install), or an explicit
"servers currently worth protecting" pass that puts ice on a remote before
an agenda goes in.

Earlier tuning iterations, kept for the record:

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
3. Fixing free scoring (`canScore`/`applyScore` never charged the 1-click
   cost) made no measurable difference to balance (10.0% → 10.5% Corp win
   rate over 200 games).

The `sim` harness (`pnpm sim --games <N> --seed <N> --corp <difficulty>
--runner <difficulty>`) is the tool for anyone picking this back up.

## Not yet implemented

- Hard-difficulty bluffing/trap-card awareness (spec §9.3's "Hard" sketch).
- A 2-ply or deeper search for either side.
- The Runner's 1-ply lookahead still sees what a breach finds before
  deciding to go in (the evaluator scores the state after the access). With
  the run bonus the decision to continue comes out the same either way, so
  it doesn't change what the bot does, but it isn't principled.
