# AI status

`packages/ai` is a weighted-sum evaluator (`src/eval.ts`, its weights in `WEIGHTS`; the policies' own thresholds sit beside the rules that use them) that reads only `PlayerView`, a 1-ply lookahead that `apply()`s each legal action (`src/bot.ts`, with a `ScoreBonus` hook for policies), per-side policies (`src/policy/corp.ts`, `src/policy/runner.ts`), a shallow search for the Corp (`src/policy/corpSearch.ts`), and a bot-vs-bot harness (`src/sim.ts`, playing the decks in `docs/DECKS.md`; CI runs 200 games). The app calls the bot on the main thread.

## Guarantees

- 0 crashes and 0 illegal actions in every sim run so far. A bot returning an illegal action is a crash (spec §9.1).
- No cheating: `test/noCheat.test.ts` plays whole bot games on the starter and standard decks and, at every decision with a choice, reshuffles the other side's hidden cards and checks the chosen action stays the same. Other cases swap hidden zones for different cards, and one covers the Corp's search with a changed game RNG. The rules are enforced by lint too: no package imports another's files, only its entry point.
- The Corp's search never plays on the real `GameState`. It plays on a belief state built from `view(state, "corp")`, with the Runner's grip, stack and set-aside cards replaced by a stand-in and a fixed RNG.
- Speed: over 100 Normal games a Corp decision takes 0.86 ms on average, 5.3 ms at p99 and 11.7 ms at most (spec §9.1 targets under 300 ms). There's no time cap, so a seed replays the same on any machine, and the bot's RNG is seeded separately from the game's.
- Easy Corp is the Normal Corp without the search or rezzing ice on approach, and on 40% of its action-phase decisions it takes the next-best action (`EASY_CORP_MISTAKE_RATE`). Easy Runner uses a simpler evaluator (`evaluateSimple`: agenda points, credits, and grip cards up to `EASY_RUNNER_GRIP_WANTED` = 2). Hard differs from Normal only by dropping the Corp's unprotected-agenda gate, which with the search makes no measurable difference.

## Baseline

**Decks.** The sim plays the app's default game, the System Gateway starter decks (The Syndicate vs The Catalyst), so the bots are measured on the game a new player gets. `--corp-deck <id>` and `--runner-deck <id>` pick other decks from `packages/data/src/decks.ts`. `standard` cycles through that side's standard decks (game `i` plays deck `i` mod n), so both set to `standard` covers all 12 pairings every 12 games.

`pnpm sim --games 200` (`pnpm sim:check` is seed 1), Normal vs Normal, starter decks, 2026-09-16:

| Seed | Turns | Corp / Runner | Win conditions | Wall time |
| --- | --- | --- | --- | --- |
| 1 | 25.2 | 42.5% / 57.5% | agenda 121, flatline 58, decked-out 21 | 28 s |
| 2 | 25.3 | 42.0% / 58.0% | agenda 121, flatline 57, decked-out 22 | 29 s |
| 1001 | 27.5 | 53.0% / 47.0% | agenda 103, flatline 72, decked-out 25 | 29 s |

"decked-out" is the Corp drawing from an empty R&D; its starter deck is 34 cards.

Standard decks, `pnpm sim --games 200 --seed 1 --corp-deck standard --runner-deck standard`: 29.2 turns, Corp 59.5% / Runner 40.5%, {agenda 170, flatline 30}, 35 s.

Game `i` of a sim uses seed `seed + i`, so `--seed 2` shares 199 of its 200 games with `--seed 1`. Use a distant seed (1001) for an independent check. A 2-point swing over 200 games is noise.

Spec §13's M6 exit test asks, over 500 games, for games under 40 turns and neither side above ~70% at Normal. `pnpm sim --games 500 --seed 1` gives 25.9 turns, Corp 41.4% / Runner 58.6%, 0 crashes and 0 illegal actions, in 68 s: met.

Easy Corp, 100 games (issue #48): vs Easy Runner, Corp 31.0% (seed 1) and 38.0% (seed 1001), 16.6–17.1 turns (after issue #61); vs Normal Runner, 17.0% and 24.0% (after issue #49). `test/easyCorp.test.ts` checks it has ice installed after its third turn in at least 18 of 20 games. Hard vs Hard (50 games, seed 1): Corp 50.0%, 23.8 turns.

## How the bots play

**Mulligan** (`policy/mulligan.ts`, both sides, every difficulty): the Corp redraws a hand with no ice and no economy, the Runner one with no icebreaker and no economy; otherwise they keep. An economy card is any non-ice, non-agenda card whose script gives its player credits.

**Runner** (`policy/runner.ts`):

- Hard gate: never runs a server whose rezzed ice carries known damage at least the size of its grip (`knownLethalDamage`, the engine's `knownIceDamage`), unless that damage is 0.
- With an empty grip and cards in its stack, it draws before it runs: a trap on access flatlines it too.
- Access order: when a breach asks which card to access next, it takes R&D's or HQ's card before the root's. This is a fixed rule because scoring it 1-ply would see the accessed card before choosing.
- Never installs a unique card while a copy is installed (`supersededByActivating`); it would only trash the first.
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

Don't retry these blind. 200 games, Normal vs Normal, seed 1, unless noted. Results before issue #54 used 40-card round-robin decks, so compare them with each other, not with the baseline.

| Change | Result | Kept? |
| --- | --- | --- |
| Corp search (#2), then the discard rule, rez on approach, Archives ice at 1, safe home | Corp 20.5% → 30.5% → 33.0% → 40.0% → 54.5% (41.8 turns) → 46.5% (35.0 turns) | Yes. Safe home kept for game length: without it 41% of games passed 50 turns |
| The #2 rules without the search | Corp ~27% (seeds 1 and 1001): the search is worth ~20 points | — |
| No `isUnprotectedAgendaInstall` with the search on (Hard Corp) | 46.5% / 46.0% (seed 1001): no change | Gate kept for Easy |
| Relaxing `isUnprotectedAgendaInstall` before the search (50 games) | Corp 14% → 8% | No |
| Rebalancing `WEIGHTS` (more for ice and advancement, less for HQ cards) | Corp ~0% → ~14% (games ~64 turns then) | — |
| Install over cards (#3, #5, #6); no asset over an unrezzed asset (#34) | No measurable change | Yes |
| Easy Corp on the full evaluator (#48) | Easy vs Easy Corp 0% → 66% (50 games). Next-best share 0.25 / 0.4 / 0.6 vs a Normal Runner: 31% / 26% / 32% | Yes, 0.4 |
| Runner grip capped at max hand size (#49, standard decks) | Draws past hand size ~21 → ~0 a game; Corp 74.2% → 62.5% | Yes |
| `economyPlayBonus` (#49) | Broke-Runner click-credits 2.0 → 0.5 a game | Yes |
| Grip cards past the third worth 1; bonus per credit up to 4–6; banning click-credit while an economy event is playable (#49) | No gain, or Corp 44–61% with twice the installs | No |
| Easy Runner draws first with an empty grip (#61, Easy vs Easy, 100 games) | Empty-grip turns ~500 → 10; Corp 37% → 31%, 20 → 17 turns | Yes |
| Corp prefers draws, asset rezzes and economy operations over click-credits (#40, starter decks) | Click-credits 16.1 → 9.3 a game; Corp 41.0% → 54.0% (seed 1001: 38.0% → 64.5%) | Yes |

## Open ideas

- Value ice on HQ and R&D by what the Runner's rig breaks, or search central ice installs: most stolen agendas come from the centrals, which the search doesn't cover.
- A Runner reply that clicks for credits or runs twice, to see whether the reply model is too kind to the Corp.

## Not built

- Hard difficulty's opponent-knowledge model, bluffing and trap play (spec §9.3–§9.4).
- The search's Runner reply is one run per server from its current credits: it doesn't click for credits, play events or run a server twice, and turn-begin triggers aren't modeled. The Corp's own remaining clicks aren't planned beyond the next install.
- Installing ice on a central server, clicking for credits, drawing and operations aren't searched.
- The Runner's 1-ply lookahead sees what a breach finds before deciding to go in (it scores the state after access). The run bonus makes the decision the same either way, but it isn't principled.
- The lookahead also applies actions with the game's real RNG, so it sees how a random outcome lands (e.g. which grip card a subroutine's damage trashes). Changing only the game RNG changed 2 of about 240 Runner encounter decisions over 12 starter-deck games; its hidden cards changed none.
