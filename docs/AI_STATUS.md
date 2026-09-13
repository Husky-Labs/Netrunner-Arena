# AI status

`packages/ai` is a weighted-sum evaluator (`src/eval.ts`, every weight in `WEIGHTS`) that reads only `PlayerView`, a 1-ply lookahead that `apply()`s each legal action (`src/bot.ts`, with a `ScoreBonus` hook for policies), per-side policies (`src/policy/corp.ts`, `src/policy/runner.ts`), and a bot-vs-bot harness (`src/sim.ts`; CI runs 200 games). `src/worker.ts` exists, but the app calls the bot on the main thread.

## Guarantees

- 0 crashes and 0 illegal actions in every sim run so far. A bot returning an illegal action is a crash (spec §9.1).
- No cheating: `test/noCheat.test.ts` changes the other side's hidden zones and checks the chosen action stays the same.
- Easy uses a simpler evaluator. Hard differs from Normal only by dropping the Corp's unprotected-agenda gate. Each decision has a 2-second cap, falling back to the best action scored so far, and the bot's RNG is seeded separately from the game's.

## Baseline

`pnpm sim --games 200 --seed 1`, Normal vs Normal, on main 2026-09-13 (after issues #3–#7):

```
Average game length: 22.5 turns
Win rate — Corp: 20.5%, Runner: 79.5%
Win conditions: {"flatline": 40, "agenda": 156, "decked-out": 4}
```

Spec §9.5 asks for games under 40 turns (met) and neither side above ~70% (not met). Compare before and after with the same seed; a 2-point swing over 200 games is noise.

## How the bots play

**Runner** (`policy/runner.ts`):

- Hard gate: never runs a server whose rezzed ice carries known damage at least the size of its grip (`knownLethalDamage`).
- `runValue` scores starting a run: the agendas a breach would likely find (judged from the Runner's view) times the chance of getting past the ice, less a cost for bouncing. A server already run this turn is discounted. A run's payoff lies beyond 1-ply; without this term the Runner never ran.
- `midRunBonus` during a run: keeping the run alive is worth most of what it's after, a strength boost counts only while a fitting breaker is still too weak, and breaks prefer subroutines that end the run (`brokenSubroutineWeight`).

**Corp** (`policy/corp.ts`):

- `isUnprotectedAgendaInstall` (Easy and Normal) vetoes installing an agenda into an unprotected remote unless it can be scored this turn.
- Rezzes an upgrade with an approached-server trigger (Manegarm Skunkworks, Anoetic Void) as the Runner approaches; to the evaluator that rez is only spent credits.
- Installing into a server with cards in it: answers the trash prompt with Done, and won't install an agenda or asset over an agenda, an advanced card or a rezzed card.

**Evaluator** (`eval.ts`): `runnerIcebreakerType` is 12 per kind of ice the Runner's breakers cover. At 5 the Runner won slightly more but installed a program about once every three games, so a human Corp would almost never see ice broken. `remoteIsSafe` values Corp remotes the Runner likely can't get into. Overclock's run credits aren't valued; only `runner.credits` is.

## Already tried and measured

Don't retry these blind.

- **Rebalancing `WEIGHTS`** (higher ice and advancement, lower cards in HQ): Corp from ~0% to ~14%, back when games ran ~64 turns.
- **Relaxing `isUnprotectedAgendaInstall`** to veto only a fully naked install with no clicks left: worse, Corp 14% → 8% over 50 games. Reverted; the gate's doc comment records it.
- **Charging the 1-click score cost:** no measurable change (Corp 10.0% → 10.5% over 200 games).
- **Before 2026-09-13** games ran 66.7 turns, with the Corp decking itself in 180 of 200. The Runner never ran, and the Corp mostly clicked for credits (an engine bug charged rez costs at install). The run bonus and the install-cost fix brought games to ~22 turns.
- **Issues #3, #5 and #6** (Ansel/Brân installs, Overclock run credits, installing over cards) didn't move the numbers. Over 100 games the Corp answered all 310 install trash prompts with Done.
- **Trace after the run bonus** (8 games): 235 runs (188 successful) and 27 agendas stolen; the Corp installed 10 agendas and scored 2.

## Where the Corp loses

The Corp loses mostly to steals and wins mostly by flatline. It installs and advances but rarely scores: the Runner's pressure on remotes finds agendas first, and a 1-ply evaluator can't see that coming. The most promising levers:

- a 2-ply look at the Runner's best reply before committing an install (spec §9.1 says the bot is "not a search", so decide that first; see the spec's §16);
- an explicit "servers worth protecting" pass that ices a remote before an agenda goes in.

## Not built

- Hard difficulty's opponent-knowledge model, bluffing and trap play (spec §9.3–§9.4).
- Search deeper than 1-ply.
- The Runner's 1-ply lookahead sees what a breach finds before deciding to go in (it scores the state after access). The run bonus makes the decision the same either way, but it isn't principled.
