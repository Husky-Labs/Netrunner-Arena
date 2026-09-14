# Rules questions and simplifications

Where the engine knowingly differs from the Comprehensive Rules or card text, plus engine mechanisms a reader wouldn't guess. Fixed bugs don't belong here; they're in PR history. When an entry is fixed, delete it, or keep only what's still simplified.

Entry format:

```
## <short title>
- **Where:** files
- **Rule:** what the rules or card text say
- **What we do:** the engine's behavior, and why it's safe
- **Status:** open | simplification
```

## Paid-ability windows outside the action phase

- **Where:** `packages/engine/src/phases/turn.ts` (`advance`), `packages/engine/src/actions/rezScore.ts`
- **Rule:** CR v26.03 §5.6.1b gives the Corp a window to rez non-ice cards and score agendas in the draw phase, before its turn formally begins. §5.6.2a gives one after every action, the last included. §5.6.3b gives one after discarding, for rezzing and paid abilities but not scoring.
- **What we do:** after the Corp's last click, the action phase waits in the §5.6.2a window only while an agenda can be scored, until the Corp scores it or passes. With nothing to score it ends at once, so there's no window after the last click just to rez or use a paid ability. The draw-phase and discard-phase windows are never offered. The draw-phase one matters only for an agenda the Corp passed on scoring, or if something changes before the turn begins. This under-offers a window, never over-offers one.
- **Status:** open, low impact. Fix: a draw-phase window before `turn-begins` in `corp-turn-begin`, which `pass` would move on from.

## Rez windows during a run

- **Where:** `packages/engine/src/actions/legal.ts` (`legalRunActions`), `packages/engine/src/phases/run.ts` (`approach-server`), `packages/engine/src/actions/rezScore.ts` (`canRez`)
- **Rule:** CR §11.4 gives the Corp paid-ability windows in Encounter Ice and Movement as well, for any card.
- **What we do:** the Corp may rez the approached ice during Approach Ice, and assets or upgrades in the attacked server's root in `approach-server`, just before `approached-server` triggers (Manegarm Skunkworks, Anoetic Void). That window only pauses when there's something affordable to rez, a small tell the AI doesn't use. There's no rez window in Encounter Ice or earlier in Movement, and none for cards in other servers. Outside a run, non-ice cards are rezzed only on the Corp's turn. This under-offers.
- **Status:** open.

## Bad publicity fund isn't spendable

- **Where:** `packages/engine/src/state/run.ts` (`RunState.badPublicityFund`), `packages/engine/src/phases/run.ts` (`startRun`)
- **Rule:** CR §11.4.1b/§10.6: at initiation the Runner gets a fund equal to the Corp's bad publicity, spendable during the run.
- **What we do:** the fund is set but nothing spends it. No System Gateway card gives bad publicity, so it's always 0.
- **Status:** open, no effect in this card pool. Fix: spend it in `payRunnerCredits` (`actions/costs.ts`).

## A costless "you may" always happens

- **Where:** card scripts in `packages/engine/src/cards/`
- **Rule:** "you may [gain / draw / place]" is optional.
- **What we do:** when it has no cost or downside and nothing to choose, it just happens: Cookbook's and Conduit's virus counters, Superconducting Hub's draw, Zahya Sadeghi's credits. A "may" that picks cards is a real prompt (`chooseCards` with a Done option), and one with nothing eligible does nothing.
- **Status:** simplification.

## Installing over cards already in a server (CR §8.5.6)

- **Where:** `packages/engine/src/effects/resolve.ts` (`installTo`, `finishCorpInstall`, `selfServer` pool), `packages/engine/src/actions/install.ts`, `packages/engine/src/actions/installRules.ts`
- **What we do:** `click-install` names only the card and the server. Installing an agenda or asset into a remote that holds one trashes the old card as part of the install (the button says so). Then, when the card is ice and the server already has ice, a `chooseCards` prompt lets the Corp trash that ice one piece at a time until Done. The cost is paid after that, counting only the ice left. Ansel 1.0 installs the same way.
- **Simplifications:** the card is placed before the Corp chooses what to trash, so a remote emptied by trashing isn't destroyed under it (the cost and on-install effects still wait). Affordability is checked with nothing trashed, so ice the Corp could only pay for after trashing ice isn't offered. Brân 1.0's install doesn't offer to trash. Only ice can be trashed this way, and only while installing ice, where it lowers the cost: trashing an upgrade, or a root card while installing ice, isn't offered, since no card in the pool gains from it.
- **Status:** simplification.

## Installing a program over full memory (CR §8.5.6c)

- **Where:** `packages/engine/src/effects/resolve.ts` (`installRunnerCard`, `finishRunnerInstall`), `packages/engine/src/actions/installRules.ts` (`canMakeRoomFor`), `packages/engine/src/actions/install.ts`
- **Rule:** CR §8.5.6c and §3.9.3b: installing a program, the Runner may first trash any number of installed programs, and must trash enough that the new program fits their memory limit. In CR §8.5.16 the trashing comes before the install cost is paid.
- **What we do:** a program that fits installs without asking. One that doesn't is installable while trashing installed programs, hosted ones included, could make room; a `chooseCards` prompt then asks for one program at a time until it fits, and the cost is paid after that. The install action, Pantograph and Mutual Favor all install this way.
- **Simplifications:** the Runner can't trash programs it doesn't need to, neither when the program already fits nor once it does. Nothing in this card pool rewards trashing your own program. While the Runner chooses, the card waits where it was (the grip, or the stack for Mutual Favor) rather than in the play area.
- **Status:** simplification.

## Ansel 1.0 / Brân 1.0 install subroutines

- **Where:** `packages/engine/src/cards/30038-ansel-1-0.ts`, `30039-bran-1-0.ts`, `packages/engine/src/effects/resolve.ts` (`hqOrArchives` pool; `install` and `installIceInwardOfSelf` card actions), `packages/engine/src/actions/installRules.ts` (`affordableCorpDestinations`, `placeCorpCard`)
- **What we do:** both are `chooseCards` over HQ and Archives with Done. Ansel offers agendas, assets, upgrades and ice, then a legal destination the Corp can pay for (not asked when there's only one), paying install costs. Brân offers ice only and installs it free where Brân is, pushing Brân out one position; `RunState.approachIndex` moves with it, so the run meets the new ice after passing Brân. The ice's remaining subroutines resolve afterward.
- **Simplification:** the destination prompt doesn't name the card, because the Runner sees the prompt.
- **Status:** simplification.

## Access order in a breach (CR §7.3.4)

- **Where:** `packages/engine/src/phases/breach.ts` (`continueBreach`, `resolveAccessOrder`)
- **Rule:** the Runner chooses each card to access next from the current candidates: the cards in the root and, for a central, the cards in HQ, R&D or Archives (CR §7.3.4, §7.4.1).
- **What we do:** while a root card and an R&D or HQ access are both left, an `access-order` prompt offers each root card or the central's next card. Otherwise nothing is asked: several cards in a remote's root, and Archives, are accessed in a fixed order. That order only matters when one access changes a later one (a trap, or credits spent on a trash).
- **Status:** simplification.

## Checkpoints: unique cards and consoles

- **Where:** `packages/engine/src/phases/checkpoint.ts`, `packages/engine/src/actions/apply.ts` (`finalize`), `packages/engine/src/actions/installRules.ts` (`breaksConsoleLimit`)
- **Rule:** CR §10.1.1 and §10.3.1d: at a checkpoint, of 2 or more active unique (◆) cards with the same name, all but the one that became active most recently are trashed, and that trash can't be prevented. Consoles follow the same rule: all but the newest installed console are trashed.
- **What we do:** the engine has no general checkpoint. `apply` runs `checkpoint` after the action or prompt answer, after its triggers, and after each phase advance. The newest copy is the one with the latest `installed`, `rezzed` or `scored` event in that `apply`. Older copies go through the normal trash as `trashed` events marked `unique`, which triggers see. A second console can't be installed at all (`breaksConsoleLimit`), so the old one is never replaced.
- **Status:** simplification (uniqueness); open (consoles).

## Engine mechanisms worth knowing

Not simplifications; listed because they aren't obvious from one file.

- **Persistent** (AMAZE Amusements): `TriggeredAbility.persistsIfTrashed`. When such a card is trashed while being accessed, `recordPersistentTriggers` (called from `phases/breach.ts`) records its trigger on `RunState.persistentTriggers`, and `persistentMatches` (`effects/triggers.ts`) resolves it when the run ends without the active-card check. `EffectContext.frozenSelfServerId` stands in for the server it was in.
- **Triggers behind a prompt:** triggers that fire while a prompt is pending wait on `GameState.pendingTriggers` and resolve, re-checked, once it's answered (`effects/triggers.ts`).
- **Prompts mid-ice:** a subroutine that asks something sets `RunState.subroutineResumeIndex`, and `resumeSubroutines` (`phases/run.ts`) finishes the ice afterward (Karunā's jack-out, Ansel's trash). Resolution stops if the game ends.
- **Choosing subroutines to break:** when an ability can't break every eligible subroutine, `breakChoices` (`actions/breaker.ts`) offers one `break-subroutines` action per combination.
- **Bioroid self-break:** `BreakAbility.selfBreak` with a click cost; the ice is its own breaker and there's no strength check.
- **Run credits** (Overclock): `RunState.runCredits`. Every Runner payment goes through `payRunnerCredits` (`actions/costs.ts`), which spends run credits first; conditions on the Runner's credits (Whitespace) and "lose credits" use the pool only.
- **Install costs and leaving play:** Corp agendas, assets and upgrades install free (the printed cost is the rez cost); ice costs 1 credit per ice already protecting the server. A card leaving play loses its counters and rezzed status; an effect that needs the counters of a card that trashed itself as a cost reads `EffectContext.lastKnownCounters`.
