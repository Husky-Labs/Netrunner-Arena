# Rules Questions

Open ambiguities in the Comprehensive Rules encountered during implementation, each
implemented with the most conservative reading per spec §0.5 until resolved.

Format per entry:

```
## <short title>
- **Where:** file/module
- **Question:** the ambiguity
- **Conservative reading implemented:** what we did
- **Status:** open | resolved (<resolution + date>)
```

## Paid-ability windows outside the action phase (M3 scoping)

- **Where:** `packages/engine/src/phases/turn.ts` (`advance`), `packages/engine/src/actions/rezScore.ts`
- **Rule:** CR §5.6.1b, §5.6.2a, and §5.6.3b each grant the Corp a paid-ability
  window — in which they may rez non-ice cards and score agendas — in the
  draw phase (before the mandatory draw), every iteration of the action
  phase, and the discard phase (after discarding), respectively.
- **What we implemented:** `rez`/`score` are legal any time it's the Corp's
  turn and no prompt is pending (see `legalActions`), which covers the action
  phase correctly. However, `advance()` runs the draw phase (gain clicks →
  mandatory draw) and the no-discard-needed path of the discard phase
  straight through without stopping, so a bot/UI never actually gets offered
  those two specific windows — only the ever-present action-phase window.
- **Why this is the conservative reading:** those two extra windows only
  matter if state changed since the moment they'd open in a way that newly
  enables a rez or a score (e.g., an end-of-turn/start-of-turn trigger adds
  credits or advancement) — nothing that exists before M5's card scripts can
  do that, so no card in System Gateway is affected yet. Not stopping there
  is strictly more conservative than incorrectly *allowing* an action; it
  only under-offers a window, never over-offers one.
- **Status:** open — revisit when scripting M5 cards with turn-begin/end
  triggers that could make a rez or score newly available in one of these
  windows (e.g. anything that grants credits or advancement "when your turn
  begins"). At that point, `advance()` needs to actually pause in
  `corp-draw` (before the mandatory draw) and at the end of `corp-discard`,
  the same way it already pauses for `corp-action`.

## Icebreaker "break up to N" auto-selects lowest-index subroutines (M4 scoping)

- **Where:** `packages/engine/src/actions/breaker.ts` (`eligibleSubroutines`, `applyBreakSubroutines`)
- **Rule:** when an icebreaker ability breaks "up to N" subroutines and more
  than N eligible unbroken subroutines exist, the Runner normally chooses
  *which* ones to break.
- **What we implemented:** the engine always breaks the lowest-index eligible
  subroutines first — there's no choice prompt.
- **Why conservative:** every M4 test ice has exactly one subroutine, so this
  never actually matters yet; auto-picking never breaks a *different* set
  than a human would when there's nothing to choose between.
- **Status:** resolved (found in the 2026-09 QA pass: Brân 1.0's self-break
  always broke its no-op install subroutine). `break-subroutines` now takes
  `subroutineIndices`; when an ability can't take every eligible subroutine,
  `breakChoices` in `breaker.ts` lists each combination and `legalActions`
  offers one action per combination, labeled with the subroutines' text.
  Without `subroutineIndices` the old lowest-index behavior still applies.

## Corp gets only two rez windows during a run (M4 scoping, widened after the 2026-09 QA pass)

- **Where:** `packages/engine/src/actions/legal.ts` (`legalRunActions`),
  `packages/engine/src/phases/run.ts` (the `approach-server` phase),
  `packages/engine/src/actions/rezScore.ts` (`canRez`)
- **Rule:** CR §11.4's Encounter Ice and Movement phases both include a
  Corp-eligible paid-ability window (e.g. the Corp could rez an unrelated
  asset mid-run), and upgrades like Manegarm Skunkworks and Anoetic Void are
  rezzed in the last one, just before "whenever the Runner approaches this
  server" triggers.
- **What we implemented:** Approach Ice offers the Corp rez/no-rez on the
  approached ice. Once the Runner is past all of a server's ice, the run
  enters `approach-server`: if the Corp could rez an asset or upgrade in
  that server's root, it decides (rez any of them, then no-rez to let the
  Runner in); otherwise the run moves straight on. `approached-server` fires
  after that, and its triggers resolve before the breach. There is no rez
  window during Encounter Ice or earlier in Movement, and none for cards in
  other servers. Outside a run, non-ice cards are only rezzed on the Corp's
  own turn. Agendas are never rezzed.
- **Why conservative:** the windows that are offered are the ones scripted
  cards need; the rest under-offer the Corp an option rather than allow an
  illegal one. The approach window only pauses when there's something to
  rez, which hints to an attentive Runner that the Corp has an affordable
  card there — a small information leak the AI doesn't use.
- **Status:** partly resolved (approach-server window, 2026-09-13); the other
  windows stay open alongside the general paid-ability-window gap above.

## Installing over cards already in a server (found in the 2026-09 QA pass, issue #6)

- **Where:** `packages/engine/src/effects/resolve.ts` (`installTo` card
  action, `finishCorpInstall` effect, `selfServer` pool),
  `packages/engine/src/actions/install.ts` (`applyClickInstall`),
  `packages/engine/src/actions/installRules.ts` (`agendaOrAssetInRoot`)
- **Rule:** a remote's root holds at most one agenda or asset (CR §8.5.2b).
  When installing a card into a server, the Corp may first trash any cards
  already installed in that server (CR §8.5.6). That is how an agenda or
  asset goes into a remote that already has one. Ice costs 1 credit for
  each piece of ice already protecting the server, so trashing ice first
  lowers the cost. Trashed cards go to Archives faceup if they were rezzed,
  facedown if not.
- **What we implemented:** `click-install` still names only the card and
  the server, so `legalActions` offers one action per server, never one
  per set of cards to trash. Installing an agenda or asset into a remote
  that holds one trashes the old card as part of the install, and the
  button says so ("Install Offworld Office in Remote 1, trashing Nico
  Campaign"). Then, if anything else is installed in that server (root or
  ice), a `chooseCards` prompt lets the Corp trash cards there one at a
  time until it picks "Done". The install cost is paid after that, counting
  only the ice left. Ansel 1.0's install goes through the same steps.
- **Simplifications:**
  - The card is placed in the server before the Corp chooses what to trash,
    not after. Otherwise a remote emptied by the trashing would be
    destroyed under the new card. The install cost and on-install effect
    still wait until the trashing is done, and nothing else can happen
    while the prompt is up, so only the table during the prompt differs.
  - Whether the Corp can afford an install is checked at the cost with
    nothing trashed. A Corp that could only pay for ice after trashing ice
    in that server isn't offered that install.
  - Brân 1.0's install (directly inward of Brân, ignoring all costs)
    doesn't offer to trash anything.
- **Status:** resolved.

## Install costs, memory and counters (fixed in the 2026-09 QA pass)

- **Where:** `packages/engine/src/actions/installRules.ts`, `packages/engine/src/state/zones.ts` (`moveCard`)
- **Rule:** a Corp agenda, asset or upgrade costs nothing to install (its
  printed cost is its rez cost); ice costs 1 credit per piece of ice already
  protecting the server. A program's memory is freed when it leaves the rig.
  A card leaving play loses its counters and rezzed status.
- **What we implemented:** exactly that. The earlier engine charged the
  printed rez cost at install (and again at rez), never freed memory, and
  let counters follow cards into discard piles. An effect that needs a
  card's counters after the card trashed itself as a cost (Fermenter,
  Clearinghouse) reads `EffectContext.lastKnownCounters`.
- **Status:** resolved.

## Bad publicity fund is tracked but not spendable (M4 scoping)

- **Where:** `packages/engine/src/state/run.ts` (`RunState.badPublicityFund`),
  `packages/engine/src/phases/run.ts` (`startRun`)
- **Rule:** CR §11.4.1b/§10.6 — at Initiation, the Runner fills a "bad
  publicity fund" equal to the Corp's bad publicity, spendable like credits
  for the remainder of the run.
- **What we implemented:** `badPublicityFund` is set from `corp.badPublicity`
  at run start but no payment path (install, breaker costs, etc.) draws from
  it — everything still pays from `runner.credits` only.
- **Why conservative:** bad publicity is always 0 until an M5 card grants it,
  so the fund is always 0 too; not being spendable can't currently allow an
  illegal (underpaid) action.
- **Status:** open — wire it into `costs.ts`'s `payRunnerCredits` (which
  already spends a run's own credits, Overclock's, before the pool) once an
  M5 card can actually give the Corp bad publicity.

## "You may [beneficial, costless]" always happens (M5 scoping); target selection is now a real choice

- **Where:** `packages/engine/src/effects/resolve.ts` (`chooseCards`), various card scripts under `packages/engine/src/cards/`
- **Rule:** many cards read "you may [gain/draw/trash]" (a real optional
  decision) or "trash 1 installed program" (the Corp specifically chooses
  which one among the Runner's rig).
- **What we implemented:** choosing *which* cards is a real prompt since
  2026-09-13. The `chooseCards` effect asks for one card at a time from a
  pool (HQ, Archives, an R&D search, installed Runner or Corp cards, ice)
  until enough are chosen, with a "done" option where the text says "may",
  "up to" or "any number": Sprint, Hansei Review, Seamless Launch,
  Retribution, Above the Law, Ballista, Ansel 1.0, Longevity Serum, Spin
  Doctor, Malapert Data Vault, Send a Message, Anoetic Void, Haas-Bioroid,
  Tāo Salonga, and Carnivore's grip cost. Modal "or" choices are real too
  (NBN: Reality Plus, Predictive Planogram). In the UI the choosable cards
  glow and clicking one chooses it. Option labels naming a card the other
  player can't see are redacted to "a card" in their view.
- **Still simplified:** "you may X" with no cost or downside still always
  resolves X with no prompt where nothing needs choosing — Cookbook's virus
  counter, Superconducting Hub's draw, Zahya Sadeghi's credits.
- **Status:** resolved for target selection; the costless "may" shortcut
  stays open.

## Generic "choice" effect for genuine qualitatively-different decisions (post-M6 follow-up)

- **Where:** `packages/engine/src/effects/types.ts` (`Effect` kind `"choice"`),
  `effects/resolve.ts`, `actions/promptResolve.ts`, `actions/legal.ts`,
  `phases/run.ts` (`resolveUnbrokenSubroutines`, `applyContinueEncounter`),
  `effects/triggers.ts` (`fireTriggers`).
- **Why this exists:** a human playtester found that Ballista's "trash 1
  installed program or end the run" was doing nothing when unbroken — it
  had zero scripting (see docs/CARD_STATUS.md history), and more generally
  the engine had no way for a card to offer a real choice between
  qualitatively different outcomes; only random-target stopgaps existed
  (the entry above this one). Added a general `{kind: "choice", side,
  options: [{id, label, effect}]}` effect: resolving it sets a
  `pendingPrompt` (kind `"effect-choice"`) exactly like the existing
  `discard-to-hand-size`/`access-trash-decision` prompts, and
  `resolve-prompt` with the chosen option's `id` resumes by resolving that
  option's `effect`.
- **Scoping decision — no pause/resume across a subroutine chain:** if a
  `choice` effect fires mid-`resolveUnbrokenSubroutines` (e.g. a subroutine
  choice) and sets a prompt, the loop stops there; `applyResolvePrompt`
  transitions the run straight to Movement once the prompt is answered,
  the same way `applyContinueEncounter`'s own tail does. This assumes the
  paused subroutine was the LAST one needing resolution on that ice this
  encounter — true for every card scripted so far (Ballista has exactly
  one subroutine). A future multi-subroutine ice whose choice isn't the
  final subroutine would need `applyResolvePrompt` to resume
  `resolveUnbrokenSubroutines` from the next index instead of assuming
  completion — not built, since nothing needs it yet.
- **When to reach for `choice` vs. the random-target stopgap above:** use
  `choice` when the branches are strategically different in kind (trash vs.
  end-the-run; gain credits vs. draw cards). Keep randomizing when the
  branches are truly symmetric (which of several identical-in-kind targets
  to hit) — building a full "choose N targets among many" UI for that case
  remains future work per the entry above.
- **Status:** resolved (implemented 2026-09-07) for the "which of two
  outcomes" shape. The "choose N specific targets" shape (the entry above)
  is still open.

## Choice-pause mid-subroutine-chain doesn't resume later subroutines (found scripting Karunā)

- **Where:** `packages/engine/src/cards/30047-karuna.ts`, `packages/engine/src/actions/promptResolve.ts`
- **Rule:** Karunā: "Subroutine Do 2 net damage. The Runner may jack out.
  Subroutine Do 2 net damage." — the Runner gets an extra jack-out window
  between the two subroutines, on top of the normal Movement-phase one.
- **What we implemented:** since 2026-09-13, a subroutine that asks
  something records where it stopped (`RunState.subroutineResumeIndex`),
  and once the prompt is answered `resumeSubroutines` (phases/run.ts)
  resolves the rest of the ice's subroutines before moving on. Karunā's
  first subroutine now does its damage, then offers the Runner "Jack out" or
  "Stay in the run"; Ansel 1.0's Corp choice of which card to trash no
  longer skips its third subroutine. Subroutine resolution also stops as
  soon as the game ends (a flatline mid-ice).
- **Status:** resolved.

## Triggers that would ask something while another prompt is up (found in the 2026-09 fixes)

- **Where:** `packages/engine/src/effects/triggers.ts` (`fireTriggers`), `GameState.pendingTriggers`
- **Problem:** triggers fire after each action. When the action left a
  prompt pending (a trash decision partway through a breach), a trigger that
  asks its own question (Pantograph on a steal, Send a Message) replaced that
  prompt, losing the first decision.
- **What we implemented:** while a prompt is pending, triggers still to
  resolve are parked on `GameState.pendingTriggers` (so `GAME_STATE_VERSION`
  is now 2) and resolve, in order, as soon as it's answered. A parked
  trigger is re-checked when it resolves (its card still active, its
  once-per-turn unused, its condition true).
- **Status:** resolved.

## Overclock's hosted credits (fixed in issue #5)

- **Where:** `packages/engine/src/cards/30029-overclock.ts`,
  `packages/engine/src/state/run.ts` (`RunState.runCredits`),
  `packages/engine/src/actions/costs.ts` (`payRunnerCredits`)
- **Rule:** "Place 5 credits on this event, then run any server. You can
  spend hosted credits during that run." — the 5 credits are only
  spendable during that one run and are lost afterward (they don't join
  the Runner's normal credit pool).
- **Was:** 5 ordinary credits via `gainCredits`, which stayed in the pool
  after the run.
- **What we implemented:** `runEffect` takes `runCredits`, and Overclock
  sets it to 5. They land on the run once the Runner picks a server (the
  event is trashed as soon as it resolves, so they sit on the run rather
  than the card). Every Runner credit payment goes through
  `payRunnerCredits`, which spends the run's credits first and then the
  pool; the matching checks (`canAfford`, `canPayRunnerCredits`) count both.
  That covers break and boost costs, trash costs on access, "unless the
  Runner pays" choices (the new `payRunnerCredits` effect, used by Manegarm
  Skunkworks and Funhouse), and installs, plays and abilities paid during a
  run. Conditions on the Runner's credits (Whitespace) and "lose credits"
  read the pool alone. The credits go away with `RunState` when the run
  ends. `GAME_STATE_VERSION` is now 3.
- **Status:** resolved.

## "Trash any number of cards from X" simplified to zero (found scripting Longevity Serum)

- **Where:** `packages/engine/src/cards/30044-longevity-serum.ts`
- **Rule:** Longevity Serum: "When you score this agenda, trash any number
  of cards from HQ." A real quantity-and-identity choice with no single
  "correct" default — unlike "may [costless, beneficial]" (always do it)
  or "trash 1 of several symmetric targets" (random pick), there's no safe
  assumption about how many of the Corp's own hand cards they'd want gone.
- **What we implemented:** since 2026-09-13, `chooseCards` with `optional`
  asks for one HQ card at a time until the Corp chooses Done, then up to 3
  Archives cards to shuffle into R&D the same way.
- **Status:** resolved.

## AMAZE Amusements' "Persistent" (survives being trashed mid-access)

- **Where:** `packages/engine/src/cards/30058-amaze-amusements.ts`,
  `packages/engine/src/cards/types.ts` (`TriggeredAbility.persistsIfTrashed`),
  `packages/engine/src/effects/triggers.ts` (`recordPersistentTriggers`,
  `persistentMatches`), `packages/engine/src/state/run.ts`
  (`RunState.persistentTriggers`), `packages/engine/src/phases/breach.ts`.
- **Rule:** "Persistent -> Whenever a run on this server ends, if the
  Runner stole any agendas during that run, give the Runner 2 tags. (If
  the Runner trashes this card while accessing it, this ability still
  applies for the remainder of this run.)"
- **What we implemented:** a general `persistsIfTrashed` flag on
  `TriggeredAbility`. When a card with such a trigger is trashed while
  being accessed (phases/breach.ts's two trash-during-access call sites),
  `recordPersistentTriggers` snapshots the trigger (card id, owner,
  trigger index, and the server it was accessed from) onto
  `RunState.persistentTriggers`. Those records ride along on the eventual
  "run-complete" event, and `effects/triggers.ts`'s `persistentMatches`
  resolves them without the usual active-card check; a
  `selfServerEqualsEventServer` condition still works via
  `EffectContext.frozenSelfServerId`, which stands in for the card's
  (now nonexistent) install location. This is a general mechanism for
  the CR "Persistent" keyword, not special-cased to this one card.
- **Status:** resolved (2026-09-13).

## Ansel 1.0 / Brân 1.0's "may install ... from HQ or Archives" subroutines

- **Where:** `packages/engine/src/cards/30038-ansel-1-0.ts`, `packages/engine/src/cards/30039-bran-1-0.ts`,
  `packages/engine/src/effects/resolve.ts` (`hqOrArchives` pool; `install`
  and `installIceInwardOfSelf` card actions),
  `packages/engine/src/actions/installRules.ts` (`affordableCorpDestinations`, `placeCorpCard`)
- **Rule:** Ansel 1.0: "You may install 1 card from HQ or Archives."
  Brân 1.0: "You may install 1 piece of ice from HQ or Archives directly
  inward from this ice, ignoring all costs."
- **What we implemented:** both are `chooseCards` over HQ and Archives
  (faceup and facedown) with a "Done" option. Ansel offers agendas, assets,
  upgrades and ice. Once the Corp picks one, it picks a destination: any
  place legal for that card type (CR §8.5.2: an agenda or asset only in a
  remote, ice and upgrades in any server, or a new remote) that it can pay
  the install cost for. Ansel doesn't waive costs, so ice pays
  the install tax. When only one destination qualifies, the Corp isn't
  asked. Brân offers only ice and puts it where Brân is, which pushes Brân
  one position out; nothing is paid. When ice lands at or inward of the
  run's position, `RunState.approachIndex` moves out with it. The run
  stays at Brân and approaches the new ice after passing Brân. The ice's
  remaining subroutines resolve after the install, or after "Done".
- **Simplifications:** the destination prompt doesn't name the card,
  because the Runner sees the prompt and the card may be hidden from them.
  Ansel's install trashes cards in the server like the install action does
  (see "Installing over cards already in a server"); a destination where it
  would replace an agenda or asset says "trashing its agenda or asset".
- **Status:** resolved.

## Bioroid ice's self-break ability (Ansel 1.0, Brân 1.0)

- **Where:** `packages/engine/src/cards/types.ts` (`BreakAbility.selfBreak`),
  `packages/engine/src/actions/breaker.ts`, `packages/engine/src/actions/legal.ts`
- **Rule:** CR: Bioroid ice has its own "Lose [click]: break 1 subroutine
  on this ice. Only the Runner can use this ability." — a break ability
  that belongs to the ice card itself, not a Runner-installed icebreaker.
- **What we implemented:** extended `BreakAbility.cost` to include
  `{clicks: number}` and added a `selfBreak` flag so the "breaker" can be
  the currently-encountered ice's own instance id (an installed
  `server-ice` card) rather than requiring `rig-program` zone, skipping
  the normal strength gate entirely (bioroid breaking isn't
  strength-based). `legalActions` now includes the current ice itself in
  the break/pump candidate list during Encounter Ice, not just the
  Runner's rig.
- **Status:** resolved — this is a real mechanic, not a simplification;
  documented here since it's a genuine architectural extension worth a
  future reader knowing about.
