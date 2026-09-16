# AI status

`packages/ai` is a weighted-sum evaluator (`src/eval.ts`, every weight in `WEIGHTS`) that reads only `PlayerView`, a 1-ply lookahead that `apply()`s each legal action (`src/bot.ts`, with a `ScoreBonus` hook for policies), per-side policies (`src/policy/corp.ts`, `src/policy/runner.ts`), a shallow search for the Corp (`src/policy/corpSearch.ts`), and a bot-vs-bot harness (`src/sim.ts`, playing the decks in `docs/DECKS.md`; CI runs 200 games). `src/worker.ts` exists, but the app calls the bot on the main thread.

## Guarantees

- 0 crashes and 0 illegal actions in every sim run so far. A bot returning an illegal action is a crash (spec §9.1).
- No cheating: `test/noCheat.test.ts` changes the other side's hidden zones and checks the chosen action stays the same. One case covers the Corp's search: it also changes the game's RNG and checks the search's answer.
- The Corp's search never plays on the real `GameState`. It plays on a belief state built from `view(state, "corp")`, with the Runner's grip, stack and set-aside cards replaced by a stand-in and a fixed RNG.
- Speed: over 100 Normal games a Corp decision takes 0.86 ms on average, 5.3 ms at p99 and 11.7 ms at most (spec §9.1 targets under 300 ms). Each decision has a 2-second cap, falling back to the best action scored so far, and the bot's RNG is seeded separately from the game's.
- Easy Corp is the Normal Corp without the search or rezzing ice on approach, and on 40% of its action-phase decisions it takes the next-best action (`EASY_CORP_MISTAKE_RATE`). Easy Runner uses a simpler evaluator (`evaluateSimple`: agenda points, credits, and grip cards up to `EASY_RUNNER_GRIP_WANTED` = 2). Hard differs from Normal only by dropping the Corp's unprotected-agenda gate, which with the search makes no measurable difference.

## Baseline

**Decks.** The sim plays the app's default game, the System Gateway starter decks (The Syndicate vs The Catalyst), so the bots are measured on the game a new player gets. `--corp-deck <id>` and `--runner-deck <id>` pick other decks from `packages/data/src/decks.ts`. `standard` cycles through that side's standard decks (game `i` plays deck `i` mod n), so both set to `standard` covers all 12 pairings every 12 games.

`pnpm sim --games 200`, Normal vs Normal, starter decks, 2026-09-16 (issue #49):

| Seed | Turns | Corp / Runner | Win conditions | Wall time |
| --- | --- | --- | --- | --- |
| 1 | 25.2 | 42.5% / 57.5% | agenda 120, flatline 58, decked-out 22 | 28 s |
| 2 | 25.3 | 42.0% / 58.0% | agenda 121, flatline 57, decked-out 22 | 29 s |
| 1001 | 27.5 | 53.0% / 47.0% | agenda 103, flatline 72, decked-out 25 | 29 s |

"decked-out" is the Corp drawing from an empty R&D; its starter deck is 34 cards.

Standard decks, `pnpm sim --games 200 --seed 1 --corp-deck standard --runner-deck standard`: 29.2 turns, Corp 59.5% / Runner 40.5%, {agenda 170, flatline 30}, 35 s.

Game `i` of a sim uses seed `seed + i`, so `--seed 2` shares 199 of its 200 games with `--seed 1`. Use a distant seed (1001) for an independent check. A 2-point swing over 200 games is noise.

Spec §13's M6 exit test asks, over 500 games, for games under 40 turns and neither side above ~70% at Normal. `pnpm sim --games 500 --seed 1` gives 25.9 turns, Corp 41.4% / Runner 58.6%, 0 crashes and 0 illegal actions, in 68 s: met.

Easy Corp, 100 games (issue #48): vs Easy Runner, Corp 31.0% (seed 1) and 38.0% (seed 1001), 16.6–17.1 turns (after issue #61); vs Normal Runner, 17.0% and 24.0% (after issue #49). `test/easyCorp.test.ts` checks it has ice installed after its third turn in at least 18 of 20 games. Hard vs Hard (50 games, seed 1): Corp 50.0%, 23.8 turns.

Until issue #54 the sim played 40-card round-robin fills of the card pool. The numbers under "Already tried and measured" and "Where the Corp loses" come from those decks, so compare them with each other, not with the baseline above.

## How the bots play

**Mulligan** (`policy/mulligan.ts`, both sides, every difficulty): the Corp redraws a hand with no ice and no economy, the Runner one with no icebreaker and no economy; otherwise they keep. An economy card is any non-ice, non-agenda card whose script gives its player credits.

**Runner** (`policy/runner.ts`):

- Hard gate: never runs a server whose rezzed ice carries known damage at least the size of its grip (`knownLethalDamage`), unless that damage is 0.
- With an empty grip and cards in its stack, it draws before it runs: a trap on access flatlines it too.
- Access order: when a breach asks which card to access next, it takes R&D's or HQ's card before the root's. This is a fixed rule because scoring it 1-ply would see the accessed card before choosing.
- Never installs a unique card while a copy is installed (`activeUniqueCopy`); it would only trash the first.
- `runValue` scores starting a run: the agendas a breach would likely find (judged from the Runner's view) times the chance of getting past the ice, less a cost for bouncing. A server already run this turn is discounted. The chance is 0 past rezzed ice that surely ends the run: no installed breaker fits, it can't be broken with clicks, and a subroutine ends the run outright or on a condition the Runner meets (Whitespace at 6 credits or less). A run's payoff lies beyond 1-ply; without this term the Runner never ran.
- `midRunBonus` during a run: keeping the run alive is worth most of what it's after, a strength boost counts only while a fitting breaker is still too weak, and breaks prefer subroutines that end the run (`brokenSubroutineWeight`).
- Playing an economy event (Sure Gamble, Creative Commission) isn't charged the grip card it uses (`economyPlayBonus`; on Easy only from a grip of `EASY_RUNNER_GRIP_WANTED` cards or fewer, the ones its evaluator counts). Otherwise a card's worth of grip outweighed the credits and the bot clicked for one credit while broke.
- Discards to hand size keep an icebreaker for a kind of ice the rig can't break, then economy, and discard anything else first (`keepPriority`).
- Installing a program that doesn't fit: tries each way of trashing programs to make room and trashes the one the evaluator minds least (`completeInstall`). Such an install is scored as finished that way.

**Corp** (`policy/corp.ts`, `policy/corpSearch.ts`):

- **Search** (Normal and Hard): on an action-phase decision that offers an install into a remote, an advance or a score, each such candidate is charged `runnerReplyLoss` of the state it leaves; every other candidate is charged the loss of the state as it stands, so it stays 1-ply. The loss plays the Runner's next turn as one run on each server that holds an agenda: the Runner policy decides the run from its own view of the belief state (its visible rig and current credits), and the simulated Corp rezzes as it would. A run that gets in costs what the Corp knows is there: every agenda in a remote (unless it can still be scored this turn), an agenda's share of HQ, R&D's share judged by count rather than order, everything in Archives. Runs are cached per decision.
- **Safe home**: when agendas wait in HQ, an iced remote with no agenda is checked with the best one placed in it. If the simulated Runner wouldn't get in, the state gets back that agenda's share of HQ. This is what makes the Corp build a scoring remote before installing into it.
- **Rez on approach** (Normal and Hard): rezzes approached ice whenever it can pay, and an upgrade with an approached-server trigger (Manegarm Skunkworks, Anoetic Void) at any difficulty. To the evaluator a rez is only spent credits, and rezzing weak ice even reads as a less safe remote. Neither here nor on its own turn does it rez a unique card while a copy is rezzed (`activeUniqueCopy`).
- **Free ice rez** (Send a Message, any difficulty): never declines while ice can be rezzed. It picks by rez cost plus subroutines (ending the run counts double), times 3 on a remote with an agenda or asset, 2 on HQ or R&D.
- **Discards** to hand size never pick an agenda while another card can go. Every card in HQ looks the same to the evaluator.
- **Its own prompts**: an action that raises a choice (Predictive Planogram) is scored by the choice's best answer, looking through up to 2 in a row, and an install that raises the trash prompt is scored as finished with Done (`settledScore`).
- **Drawing** is worth `corpDrawnCard` a card while HQ holds fewer than 3 (`drawValue`), counted from HQ growing, so playing or installing a card from HQ costs nothing for it. This covers the click to draw, Spin Doctor's rez and Planogram's draw.
- `isUnprotectedAgendaInstall` (Easy and Normal) vetoes installing an agenda into an unprotected remote unless it can be scored this turn.
- In the scoring window after its last click, scores every agenda it can, then passes.
- Installing into a server with cards in it: answers the trash prompt with Done, and won't install an agenda or asset over an agenda, an advanced card or a rezzed card.

**Evaluator** (`eval.ts`): the Corp counts credits loaded on its rezzed cards (Nico Campaign, Regolith Mining License) at half a credit each in its pool, so rezzing them and taking from them beat clicking for credits. Unrezzed ice it can't afford to rez (per server, cheapest first, from its pool) is worth 1 instead of 3. Advancement on a card that isn't an agenda (Urtica Cipher, Clearinghouse) is worth 1.5 a counter up to 3, instead of 6 with no cap. Each Runner resource is worth -3 to the Corp, which is what trashing one while the Runner is tagged gains. `runnerIcebreakerType` is 12 per kind of ice the Runner's breakers cover. At 5 the Runner won slightly more but installed a program about once every three games, so a human Corp would almost never see ice broken. `remoteIsSafe` values Corp remotes the Runner likely can't get into. Ice on Archives is worth 1 instead of 3 while no agenda is in it. Overclock's run credits aren't valued; only `runner.credits` is. The Runner's grip counts only up to its max hand size, so drawing past it gains nothing.

## Already tried and measured

Don't retry these blind. Sims are 200 games, Normal vs Normal, unless noted.

- **Issue #2, in order, seed 1:** the search alone, 20.5% → 30.5% (34.8 turns); plus the discard rule, 33.0%; plus rez on approach, 40.0% (seed 1001: 46.0%); plus Archives ice at 1, 54.5% but 41.8 turns (seed 1001: 49.0%, 40.0 turns); plus safe home, 46.5% and 35.0 turns. Safe home was kept for game length: without it the Corp sat on agendas in HQ, and 41% of games ran past 50 turns.
- **Those rules without the search** (discard, rez on approach, Archives ice): Corp 26.0% on seed 1 and 27.5% on seed 1001, about 27 turns. The search is worth about 20 points.
- **Dropping `isUnprotectedAgendaInstall` with the search on** (Hard Corp vs Normal Runner): 46.5% on seed 1, 46.0% on seed 1001. No change; the search already avoids those installs.
- **Before issue #2** (100-game trace, seed 1): the Corp installed 111 agendas, all behind one ice, and 97 were stolen from those remotes; it scored 13. HQ runs succeeded 99% of the time, 176 agendas were discarded to hand size, and with affordable ice on an approached remote the Corp declined to rez 154 times out of 272.
- **Rebalancing `WEIGHTS`** (higher ice and advancement, lower cards in HQ): Corp from ~0% to ~14%, back when games ran ~64 turns.
- **Relaxing `isUnprotectedAgendaInstall`** (before the search) to veto only a fully naked install with no clicks left: worse, Corp 14% → 8% over 50 games. Reverted; the gate's doc comment records it.
- **Before 2026-09-13** games ran 66.7 turns, with the Corp decking itself in 180 of 200. The Runner never ran, and the Corp mostly clicked for credits (an engine bug charged rez costs at install). The run bonus and the install-cost fix brought games to ~22 turns.
- **Issues #3, #5 and #6** (Ansel/Brân installs, Overclock run credits, installing over cards) didn't move the numbers. Over 100 games the Corp answered all 310 install trash prompts with Done.
- **Issue #34** (no asset installed over an unrezzed asset; an agenda still may, for the ice): 25 asset-over-asset installs → 0 over 200 games (seed 1), agenda-over-asset 44 → 52; Corp 46.5% → 46.0%, 35.0 → 34.7 turns.

- **Issue #48** (Easy Corp clicked for credits every turn: `evaluateSimple` sees no value in ice): Easy vs Easy Corp 0% → 66% (50 games, seed 1) with the full evaluator alone, 46% vs a Normal Runner. The share of next-best picks barely matters against a Normal Runner (100 games, seed 1001): 0.25 → 31%, 0.4 → 26%, 0.6 → 32%; the search is what separates Normal (61% on that seed).
- **Issue #49** (Runner drawing past hand size), 120 games on standard decks (seed 1), per game: before, 23.3 draws, 20.9 of them at or over hand size, and 22.5 cards discarded to hand size (7.5 economy, 3.4 icebreakers). The grip cap alone: 3.9 draws, 0.04 discards; Corp 74.2% → 62.5% (starter decks, 100 games: seed 1 51% → 39%, seed 1001 61% → 60%). It still took a credit over a playable economy event while at 3 credits or less 2.0 times a game; `economyPlayBonus` brought that to 0.5 (0 on starter decks), Corp 63.3% / 41% / 50%. Also measured and dropped: grip cards past the third worth 1 instead of 5 (Corp 61.7% / 51% / 57%, twice the installs); a bonus per credit up to 4–6 (Corp 44–50% on seed 1); banning click-credit and click-draw while an economy event is playable at 3 credits or less (no gain). About half of Runner turns still start at 2 credits or less.
- **Issue #61** (Easy Runner never drew with an empty grip, and the run gate blocked every run at 0 cards), Easy vs Easy, starter decks, 100 games: Runner turns starting with an empty grip 463 → 10 (seed 1) and 521 → 10 (seed 1001), with a draw in 8 → 10 and 10 → 10 of them. Corp 37% → 31% and 42% → 38%, 20.3 → 16.6 and 23.7 → 17.1 turns. Grip value alone (with 0 damage allowed through the gate) left 13 such turns, 4 without a draw: the Runner ran an unrezzed remote first and was flatlined on access, hence the draw-first gate. Easy Corp vs Normal Runner and Normal vs Normal (50 games, seed 1) are unchanged.
- **Issue #40** (Corp clicking for credits over better plays), starter decks, seed 1, 100-game traces: clicks for credits 16.1 → 9.3 a game, clicks to draw 0 → 1.9, asset rezzes 0 → 1.1, advancement on assets 9.0 → 1.4, ice installed with nothing to rez it 1.8 → 1.3; clicks for credits while Predictive Planogram or Hedge Fund could be played went to 0. Over 200 games, Corp 41.0% → 54.0% on seed 1 (30.9 → 28.3 turns), 38.0% → 64.5% on seed 1001, and 67.5% → 73.0% on standard decks (34.8 → 31.4 turns). Hard vs Hard (50 games): 46% → 60%.

## Where the Corp loses

A 100-game trace (seed 1): the Corp installed 148 agendas and scored 107. The Runner stole 121 from HQ, 94 from R&D, 31 from Archives and 19 from remotes. Remotes are mostly safe now; the centrals are where agendas go, and the search doesn't cover them (central ice installs stay 1-ply). The Corp still clicks for credits about 27 times a game. The most promising levers:

- valuing ice on HQ and R&D by what the Runner's rig breaks, or searching central ice installs;
- a Runner reply that clicks for credits or runs twice, to see whether the reply model is too kind to the Corp.

## Not built

- Hard difficulty's opponent-knowledge model, bluffing and trap play (spec §9.3–§9.4).
- The search's Runner reply is one run per server from its current credits: it doesn't click for credits, play events or run a server twice, and turn-begin triggers aren't modeled. The Corp's own remaining clicks aren't planned beyond the next install.
- Installing ice on a central server, clicking for credits, drawing and operations aren't searched.
- The Runner's 1-ply lookahead sees what a breach finds before deciding to go in (it scores the state after access). The run bonus makes the decision the same either way, but it isn't principled.
