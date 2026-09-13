# UI status (M7)

`apps/web` is a Next.js 15 (App Router, `output: "export"`) + React 19 +
Zustand + Tailwind app, exactly as spec §3.1 mandates. No game logic lives
in React: every state transition goes through `@netrunner/engine`'s
`legalActions`/`apply`/`view`, and every AI decision goes through
`@netrunner/ai`'s `chooseGameAction` — `lib/store.ts` is a thin Zustand
wrapper that holds a `GameState` and drives both.

## What works, hand-verified end to end in a real browser

- Home screen: side, difficulty, optional seed (spec §10.4).
- Full board: Corp servers (remotes, then HQ/R&D/Archives — spec §10.1),
  Runner rig (programs/hardware/resources), grip, HQ hand, stat rails for
  both sides.
- Card rendering: real NetrunnerDB images load with `loading="lazy"` and
  `referrerPolicy="no-referrer"`; a card whose identity is hidden from the
  viewer (per `view()`'s own redaction) always renders as a card back, never
  a broken image request. An image load failure falls back to a text card
  built from `CardDef` (title/cost/type/subtypes/strength/MU/trash/text) —
  confirmed by forcing the fallback path in dev.
- The one contextual action menu (spec §10.3), driven entirely by
  `legalActions` filtered to the clicked card — nothing is ever offered
  that isn't legal.
- Prompts as a bottom bar (discard-to-hand-size), board still visible
  behind it. `access-trash-decision` specifically now gets its own centered
  "payoff moment" presentation (`AccessPanel`) instead — see the Phase 1
  redesign section below.
- Encounter UI: subroutine list with broken/unbroken state (icon + text,
  not color alone), rez/no-rez via the ice's own contextual menu,
  continue/jack-out as always-available controls.
- Run confirmation before a knowingly-lethal run, once per game, dismissible,
  never blocking (spec §10.3) — reuses `@netrunner/ai`'s own
  `knownLethalDamage` so the UI's notion of "lethal" matches the bot's.
- "Rewind to start of turn" (spec §10.3), via `serialize`/`deserialize` from
  a snapshot taken at the last turn boundary.
- Game log: every `GameEvent` rendered as a readable line via a generic
  kind-to-words formatter (`lib/labels.ts`) rather than a bespoke template
  per kind — correct by construction as new event kinds are added by card
  scripts, at some cost in phrasing polish.
- The AI's turn is revealed one action at a time (`lib/store.ts`'s
  `pendingAiSteps` queue), each step paced ~450ms apart with a brief
  highlight pulse on whichever card it touched, instead of jumping straight
  to the fully-resolved state — a "Skip" control jumps to the end, and
  `prefers-reduced-motion` disables the pacing entirely (steps still apply
  one at a time internally, just with no delay between them). The human's
  own actions still apply instantly. Fixes the game feeling static and
  requiring the log to reconstruct what the opponent just did.
- Fixed viewport layout: the page no longer scrolls as a whole — the log is
  a bounded column with its own internal scroll, and both players' stat
  rails are `sticky` within the scrollable board column so they stay
  visible regardless of how much is on the board.
- Full game loop verified live for both sides at seed 1, Normal AI: home →
  play → a real ice encounter (Ping on Archives) → subroutine resolution →
  control handed back correctly.
- Static export (`next build`) succeeds and produces a working `out/`
  bundle; a Playwright smoke test (spec §12.7) drives the exact
  home → run → encounter → resolve path above.

## A real bug found and fixed while testing this milestone

Whoever acts next in a running game is **not** always `turn.activePlayer` —
a run only ever starts on the Runner's action phase, but the Corp decides
rez/no-rez mid-run while it's still nominally "the Runner's turn." Three
places had independently hand-rolled `pendingPrompt ? ... : turn.activePlayer`
and all three were wrong for that case. It never surfaced in the bot-vs-bot
sim harness only because the Runner AI turns out to essentially never
initiate a run at all (see the note in docs/AI_STATUS.md this finding
prompted) — so the buggy path was never exercised there. It surfaced
immediately in manual UI testing (clicking "Run on Archives" as a human
Runner froze the game on approach-ice). Fixed by adding a single
`decidingSide(state)` export to `@netrunner/engine` (`actions/legal.ts`)
that every consumer (`packages/ai/src/sim.ts`, the web store, the AI test
helpers) now calls instead of reimplementing.

## Known simplifications / not implemented

- **AI runs in the main thread, not a Web Worker** (spec §9.1 says "runs in
  a Web Worker"; `packages/ai/src/worker.ts` exists and is ready to be
  loaded, but wiring a monorepo TS package through Next's bundler as an
  actual `new Worker(...)` entry was judged not worth the risk under this
  session's time constraints given decisions are sub-millisecond in
  practice (see the sim harness's own benchmarks) — the UI never blocks
  noticeably as a result, so this is a performance/architecture gap, not a
  user-visible one).
- **No deckbuilder; one fixed default deck per side** (`lib/deck.ts`, the
  same round-robin fill used by the engine/AI test suites and the sim
  harness) — a real deckbuilder is explicit v1 stretch scope (spec §11).
  Both sides' identities can be chosen on the home screen (every identity in
  the pool, with its ability shown); the deck is the same whichever identity
  plays it, and faction and influence aren't checked. Rematch keeps the
  identities.
  Only 42/77 cards are scripted (see docs/CARD_STATUS.md); unscripted cards
  simply have no effect when drawn/played, which is a known, documented
  consequence of the "AI + UI now, circle back to cards later" decision,
  not a UI bug.
- **Tutorial mode not built** (spec §10.4) — no scripted tip overlay keyed
  to game events.
- **Rules reference drawer not built** (spec §10.4).
- **No IndexedDB image cache or preload toggle** (spec §10.2) — images load
  on demand from the NetrunnerDB CDN and rely on ordinary browser HTTP
  caching; offline-after-first-load for images specifically is not yet
  true (the text-fallback path, which *is* what makes the app "fully
  playable with zero images loaded," works regardless).
- **Game over has no full action-log export** — the result (with how the
  game was won) comes up over the final table after the last run's outcome
  has played, with Rematch (same side, difficulty and seed), Review the
  table, and New game, plus a seed/side/difficulty string copyable by hand.
  Spec §10.4 also asks for the log export.
- **No formal accessibility audit** — focus rings and non-color-coded state
  (rezzed/unrezzed, broken/unbroken) are in place by construction, but
  spec §10.5's full checklist (complete keyboard-only playthrough,
  `prefers-reduced-motion` beyond the blanket CSS override in
  `app/globals.css`) hasn't been walked end to end.

## Phase 1 redesign (MTG-Arena-style presentation pass)

A later session redesigned the gameplay screen's presentation layer (not
rules/AI/state logic) toward a polished digital-card-game feel, scoped to
one complete slice: a Runner turn from hand inspection through a run,
encounter, access, and end-of-turn. New/changed pieces, all in `apps/web`:

- **`components/ServerTile.tsx`** replaces the old `ServerColumn` +
  separate "Run on HQ/R&D/Archives" buttons — servers are now directly
  clickable (`role="button"` div; the ice/root `CardView`s inside stop
  their own clicks from bubbling up via `CardView`'s new
  `event.stopPropagation()`, so clicking a card still selects it instead of
  starting a run). Hover/focus on a legal run target glows
  `runner-blue` and shows a small "Run ▸" badge — never color alone.
- **`components/ContextPanel.tsx`** is the right column's single content
  switcher: an active run owns it (`RunStatusPanel`), else a selected card
  does (`ActionMenu`, logic unchanged), else it's an idle view (a few
  recent log lines + a button opening **`components/HistoryDrawer.tsx`**,
  which now holds the full log that used to be permanently visible).
- **`components/RunStatusPanel.tsx`** switches on the engine's full
  `RunPhase` (previously only `approach-ice`/`encounter-ice` had any UI at
  all — `movement` and `success` were blank). `approach-ice`/`encounter-ice`
  delegate to **`components/EncounterView.tsx`**, which enlarges the
  current ice (a `framer-motion` `AnimatePresence` fade/scale keyed by ice
  id), shows a selected icebreaker's pump/break actions inline instead of
  via the generic `ActionMenu` (which `ContextPanel` suppresses during a
  run), and gives Jack Out its own distinct, prominent button.
- **Subroutine resolution is now paced**, closing the spec §10.3 gap noted
  above: `lib/store.ts` gained `continueEncounter()`/`skipSubroutineReveal()`
  plus `resolvingIceId`/`pendingSubroutineReveals`/`revealedSubroutineIndices`
  state, mirroring the existing `pendingAiSteps` AI-turn-pacing pattern —
  the engine still resolves everything atomically in one `apply()` call
  (confirmed: `packages/engine/src/phases/run.ts`'s subroutine loop is a
  plain `for` over printed order), the store just holds the *visible*
  `gameState` back and reveals `subroutine-resolved` events one at a time
  before committing, exactly like the AI-step queue holds back committing
  until each step is revealed.
- **`components/HandFan.tsx`**: the human's own grip (only) renders as an
  overlapping, rotated fan with a `framer-motion` hover lift, in place of
  the plain flex-wrap row (still used for an opponent's face-down grip).
- **`components/AccessPanel.tsx`**: `access-trash-decision` prompts get a
  centered, larger "payoff moment" presentation instead of `PromptBar`'s
  routine bottom bar — safe as a full overlay because the engine returns no
  other legal actions while any prompt is pending, so nothing underneath
  needs to stay clickable.
- **Run-mode dimming**: non-attacked `ServerTile`s and the opponent's hand
  fade to ~40% opacity while a run is active (stat rails stay fully
  readable) — implemented as a plain conditional Tailwind class, no new
  state.
- **`components/RunPathOverlay.tsx`**: a `fixed`, `pointer-events-none` SVG
  connecting the Runner to the attacked server via `getBoundingClientRect`
  on `[data-run-anchor="runner"]`/`[data-server-id]`, recomputed on
  resize/scroll plus a 400ms poll (not a per-element `ResizeObserver` — kept
  deliberately simple). Ambient dash animation is plain CSS (a continuous
  loop, not a discrete transition, so `framer-motion` isn't the right tool
  for that specific bit) and is dropped (static line) under
  `prefers-reduced-motion`.
- **`endTurn()`** in `lib/store.ts`: there's no voluntary-pass action in
  Netrunner (confirmed against `packages/engine/src/actions/legal.ts` —
  `click-credit` is legal for the whole action phase whenever clicks
  remain, CR §5.4.2), so "End Turn" spends any remaining clicks via
  repeated `click-credit` — identical final state to clicking it by hand
  that many times, not a rules change.
- **Corp identity presence**: `CorpStatBlock` now shows the Corp's
  identity title (`view.cards[corp.identity]`, no engine change needed —
  `CorpState.identity` already existed).
- **New dependency**: `framer-motion`, used for discrete mount/exit and
  layout transitions (ice change, `HandFan` hover, `HistoryDrawer`/
  `AccessPanel` in/out). Continuous ambient effects (the run-path pulse)
  stay plain CSS. New Tailwind tokens: `runner.blue` (`#00d1ff`),
  `corp.red` (`#ff3b38`), `success` (`#22c55e`) — additive, existing
  `accent`/`corp`/`runner`/`ink`/`panel`/`line` tokens unchanged.
- Out of scope for this pass (see the plan for the full reasoning): the
  Corp's own hand fanning when the human plays Corp, a shared-element
  "card flies into the grip" access animation (currently a crossfade), and
  the deckbuilder/home/game-over screens.

## Arena table layout (supersedes the Phase 1 layout above)

The gameplay screen is now a full-window card table modeled on MTG Arena,
with no side panels, no header, and no scrolling. It replaces a single
column capped at 1400px wide, built from stacked full-width bands (stat
bar, face-down HQ row, servers, "Choose an action", stat bar, three rig
rows, hand). On a wide window that column left most of the width empty
and still overflowed vertically. Where things went:

- **Layout** (`app/page.tsx`): a five-row grid.
  - Top band: opponent avatar, the opponent's hand peeking in from the top edge, and the ⚙ menu.
  - Opponent half, midline, own half.
  - Bottom band: your avatar, and your hand running off the bottom edge.

  The piles and turn controls sit in a column at bottom-right. Everything
  mirrors when you play Corp. `main` is `overflow-clip`, not
  `overflow-hidden`: a hidden-overflow box can still be scrolled by focus
  changes and scroll-into-view, which pushed the whole table up after a run.
- **Responsive sizing** (`lib/tableLayout.ts`, unit-tested in
  `tableLayout.test.ts`; vitest now also picks up `apps/web/lib/**/*.test.ts`):
  - Each battlefield half picks the largest card width at which its current contents fit (`fitCardWidth` with `serverRowSize`/`rigSize`, measured via `lib/useElementSize.ts`), so a zone shrinks its cards as it fills.
  - The hand, avatars, zoom and piles are sized from the window by `tableMetrics` and exposed as CSS variables, which `CardView`'s size classes read.
- **Servers** (`ServerTile`, and `ServerRow` in `Board.tsx`):
  - Each server is a column: the root end sits at the Corp's edge of the table, and ice lies sideways (`CardView`'s `rotated`) stacking out toward the Runner. The column now flips correctly when the human plays Corp.
  - HQ, R&D and Archives always show their pile at the root.
  - The Run button sits at the Runner-facing end and is still named "Run on X".
- **Rig** (`RigArea`): programs, hardware and resources as labeled groups
  side by side on one row, the way the Corp's servers share one row, placed
  up against the midline. Empty groups take no space.
- **Opponent hand** (`HandPeek`): face-down backs peeking in from the top
  edge with a count, replacing the full-height face-down row.
- **Avatars** (`PlayerAvatar`, replaces `StatRail`): the identity portrait
  with credits as the big number, click pips, and chips for agenda points,
  MU, tags, link and bad publicity. The Runner's avatar is the run-path anchor.
- **Basic actions, both ways:**
  - Labeled buttons in `TurnControls`.
  - Table shortcuts: click your credit badge to gain a credit, or click your Stack (`Piles.tsx`), or R&D as Corp, to draw.

  The shortcuts are named for the object ("Credits: 5", "Stack, 34 cards"),
  so the labeled buttons stay unique for Playwright's strict `getByRole`.
- **Turn controls** (`TurnControls`, replaces `HandRow`'s button stack and
  the "Choose an action" band): one big contextual button plus small ones.
  - Your turn: End Turn.
  - During a run: Continue (accessible name still "Continue (resolve unbroken subroutines)").
  - Corp human deciding on rez: Don't rez.
  - AI's turn: the paced step label with Skip.
- **Runs** (`EncounterStage`, replaces `RunStatusPanel` and the 260px column
  that popped in mid-run):
  - A center stage covers the left part of the opponent's half while that half's cards slide right, so the attacked server, the run path and your own half (where breakers are clicked) stay visible.
  - Continue and Jack out are on the big turn button.
- **Hover zoom** (`HoverZoom`, store `hoveredCardId`): any face-up card
  shows large and upright at the left edge on hover or focus. Acting on a
  card is still the click-to-open `ActionMenu` overlay, unchanged.
- **AI reveal** (`AiReveal`, store `aiReveal`): when the AI plays, installs
  face up, rezzes, scores or uses a card the human can see, that card shows
  large in the middle of the table for about 1.5s. Toasts still cover
  everything, now at the right just below the midline.
- **Menu** (`TableMenu`): History, Rewind to start of turn, Quit to home,
  and a "You are Runner · Normal AI" caption. The e2e spec opens History
  through it.

## Run results

A run used to end with nothing on screen saying whether it worked or what
was accessed. The log couldn't say either: `describeEvent` dropped
`run-complete`'s `successful`/`accessCount`/`stoleAgenda`, and an accessed
R&D or HQ card is hidden from the Runner again by the time the UI renders,
so it read "accessed — a facedown card".

- **Engine:** the `accessed` event now carries the card's `code`
  (`phases/breach.ts`). Accessing reveals the card to the Runner, and the
  Corp's own view already shows it, so nothing leaks.
- **Log:** `describeEvent` renders `successful`, `accessCount` and
  `stoleAgenda`, and falls back to an event's own `code` for a card the view
  hides ("run complete — successful on R&D · 1 card accessed").
- **Beats** (`lib/runBeats.ts`, unit-tested): `runBeatsFromEvents` turns one
  committed batch of events into on-screen moments.
  - Each batch of accessed cards gets an outcome: stolen (with points), trashed, can't be stolen, stays put, or (AI Runner only) still deciding.
  - A run's end becomes a result: successful, failed (naming the ice whose subroutine ended it), or jacked out.
  - A card awaiting the human's own trash decision is left to `AccessPanel`. The trash then arrives as its own beat.
- **Store:** `runBeats` is a queue fed from both `commitHumanResult` and
  `revealAiStep`, with its own timer. The AI's paced playback waits while
  it's non-empty, so the next AI move never lands on top of an unseen result.
  `skipAiPlayback` skips the beats too. Beats keep their timing under
  `prefers-reduced-motion` (only the motion is dropped), since the outcome is
  information.
- **`components/RunResult.tsx`:** accessed cards fly out of the server, get
  a stamp, and fly to where they ended up (score area, Archives, or back to
  the server). Then a banner shows the result. Click the beat, press Escape,
  or use Dismiss to move on. Only the beat catches clicks. `AiReveal` hides
  while a beat is up.

- **Trash decision:** `AccessPanel` used to show a card back, because the
  card being accessed still sits in a zone hidden from the Runner (R&D, HQ,
  an unrezzed remote). `view()` now reveals the source of a pending
  `access-trash-decision` prompt to the Runner, which also means the AI Runner
  can see what it's deciding on. The panel shows the trash cost against your
  credits, the button reads "Pay 2c to trash", and the Carnivore option has a
  real label instead of "Choose".

## Breakers in the run panel

Using an icebreaker used to mean finding it on the board and clicking it,
which nothing on screen suggested, and a breaker that couldn't act showed
nothing at all.

- **Engine:** `encounterBreakers(state)` (`actions/explain.ts`, tested in
  `test/actions/encounterBreakers.test.ts`) lists every card that could be
  used against the ice being encountered. For each one it gives the card's
  strength, whether it breaks this kind of ice, its break costs after
  discounts, and why it can't break right now ("Strength 1, needs 4.
  Boosting costs 1c and you have 0c.", "Breaking costs 2c and you have 1c.",
  "Only breaks Code Gate ice."). Like `explainCardUnavailable`, it re-runs
  the `can*` checks and never decides what's legal.
- **`EncounterView`:** a "Your breakers" list under the subroutines. Each row
  shows strength against the ice's, its boost and break buttons (short labels
  from `describeBreakerAction`, e.g. "+1 strength · 1c"), and any reason it's
  blocked. A breaker for the wrong ice type is dimmed with no buttons, so
  credits don't get wasted boosting it. Hovering a row shows the card large;
  clicking its name outlines it on the board. This replaces the old "select
  the breaker first" box.
- **`HoverZoom`** moves to the right edge while the run panel is up, instead
  of covering it.

## Tokens on cards

`CardView` used to show only advancement, as a small "adv N" label, and
only on face-up cards, so the Runner never saw advancement on a face-down
card in a remote. Now every counter the engine tracks (advancement, agenda,
power, virus, credit) is drawn as a colored pill with a glyph and a count
across the card's art (`CardTokens`, with the list and labels from
`lib/tokens.ts`).

- Tokens are public, so they show on face-down cards too.
- Pills are sized from the card's own width (each card is a size container),
  so they read on the smallest board card and scale up in the zoom preview.
  On sideways ice they sit on the unrotated wrapper.
- A pill pops (`token-pop`) when its count changes.
- The card's accessible name includes its tokens ("Leech, 1 virus counter").

Hosted cards: a Trojan (Botulus, Tranquilizer) stays in the Runner's rig with
its own tokens, and a badge on each end names the other ("on Diviner" on the
program, "+ Botulus" on the ice; `CardView`'s `badge` prop).

Not covered: the score area is a
list of names by the avatar, so agenda counters on scored agendas still
have nowhere to appear.

Not yet done: animated stat changes (credits, tags, damage) on the avatars,
and moving `Toasts`/`AiReveal` onto the same queue.

## Fixes from the 2026-09-12 QA pass

Five games were played through the UI and 42 bugs logged; these are the
UI-side fixes (engine and AI fixes are in docs/RULES_QUESTIONS.md,
docs/CARD_STATUS.md and docs/AI_STATUS.md).

- **Game over** (`GameOverScreen`, `app/page.tsx`): comes up over the final
  table once the last run's outcome has played, says how the game was won
  (including a flatline), and offers Rematch, Review the table and New game.
- **End Turn** (`TurnControls`) takes a second click to confirm, since it
  sits where Continue sits during a run and spends every remaining click.
- **Run results** (`RunResult`): only the accessed cards and the Dismiss
  button take clicks, and nothing does while a beat fades out, so Run
  buttons under a result banner work. Dismiss fades out with the beat.
- **Runs:** the big button reads "Continue to the next ice" or "to the
  server" as appropriate. The Corp's rez choices (the approached ice, or
  cards in the server's root as the Runner approaches it) are buttons with
  costs in the run panel, with "Let them in" as the big button in the new
  approach-server window. The AI's card reveal stays hidden during a run,
  where it covered the rig.
- **Run panel:** "Break or weaken this ice" replaces "Your breakers", and a
  card that only lowers the ice's strength (Leech) no longer shows a
  strength of its own.
- **Card menu** (`ActionMenu`): actions come before the card image, so all
  five install destinations are visible; install and play buttons show what
  they cost ("free" for most Corp installs); hover zoom no longer shows a
  second copy of the card whose menu is open.
- **Labels and log** (`lib/labels.ts`): "Gain 1 credit" and "N clicks"
  instead of raw tokens; break buttons show discounted costs; rez buttons
  show rez costs; "Runner trashed Spin Doctor", "Corp shuffled 2 cards into
  R&D", "Damage trashed Leech from the grip"; an AI choice is logged and
  toasted ("Corp chose: …"). Log turn numbers follow `turn-begins` events
  within a batch instead of stamping it with the turn it ended in.
- **Card text** (`CardText`): "9[credit]" reads "9c".
- **Prompts** (`PromptBar`): headed "Funhouse: choose one" instead of the
  internal prompt kind.
- **Score area** (`PlayerAvatar`): scored and stolen agendas listed by name
  and points beside each avatar; hover one to see the card.
- **Purge** is only offered once there's a virus counter on the table.
- **Lethal-run warning:** only when known damage is more than the grip, and
  ignoring ice one of the Runner's icebreakers can break.
- **Default deck** (`lib/deck.ts`) respects deck limits (one Luminal
  Transubstantiation).
- **Remote numbering:** a new remote takes the lowest free number, so the
  only remote is never "Remote 2".

## Card picker for long card-choice prompts (issue #7)

Malapert Data Vault's "search R&D for a non-agenda card" put one button per
distinct card in `PromptBar`'s row — about 26 buttons for a normal deck, a
wall of text with no way to tell cards apart at a glance.

- **`lib/actionMatch.ts`'s `cardPickerOptions(view)`** decides when to
  switch presentation: the pending prompt must be a `choose-card`(-subroutine)
  kind, belong to the viewer, have more than 8 card options (excluding the
  synthetic "done" option), and none of those options may already be one of
  the table-visible cards `promptCardIds` tracks — a prompt that mixes a few
  on-table cards with a couple of off-table ones still gets the button row,
  since the row can highlight the on-table ones but a grid can't.
- **`components/CardPicker.tsx`** renders the wall as a full-screen,
  scrollable grid of `CardView`s at board size (real art, hover zoom, focus
  ring — same component the table uses everywhere else), with the prompt's
  heading and a "Done" button (only rendered when the prompt is optional,
  i.e. the engine actually included a `done` option) fixed above the grid.
  Every tile is a real `<button>`, so the whole picker is keyboard-navigable
  (Tab between cards, Enter/Space to choose) with no separate code path.
  Full-screen is safe here for the same reason `AccessPanel` gives: while a
  prompt is pending, `legalActions` returns nothing but that prompt's own
  options, so there's nothing else legal to click underneath. Sits at
  `z-[40]`, below `HoverZoom` (`z-[45]`) so the hover preview still shows on
  top of the grid.
- `PromptBar` renders `CardPicker` instead of its own button row whenever
  `cardPickerOptions` returns non-null; short lists and on-table-card
  prompts (discard, trash, shuffle back) are unaffected and keep the
  original bottom-bar treatment.
- Verified manually in the dev build by injecting a 20-option `choose-card`
  prompt into a live `GameState` (Malapert's own trigger needs a scored
  agenda from its server to reach, which the sim/AI rarely sets up
  deliberately) via the store — see the grid rendering, art, hover zoom, a
  card click resolving the prompt, and the Done button resolving it as
  optional-decline. Playwright's existing `smoke.spec.ts` doesn't reach a
  `choose-card` prompt, so it wasn't a regression risk here; a unit test for
  `cardPickerOptions` itself (`lib/actionMatch.test.ts`) covers the
  threshold, the "done" exclusion, and the on-table fallback.

## Installing over cards in a server (issue #6)

- **Install buttons** (`lib/labels.ts`): installing an agenda or asset into
  a remote that already holds one says what goes: "Install Offworld Office
  in Remote 1, trashing Nico Campaign". The price on the button is the
  install cost with nothing trashed.
- **Trash prompt:** installing into a server with other cards in it (root
  or ice) places the card, then stops at a `choose-card` prompt headed
  "Installing in HQ: you may trash cards already there first". Those cards
  glow on the table and clicking one trashes it; "Done" finishes the
  install and pays for it. Installing into a new remote or an empty server
  doesn't ask.
## Credits for this run (Overclock, issue #5)

Overclock's 5 credits can only be spent during the run it starts, and they
aren't in the Runner's credit pool.

- **`PlayerAvatar`:** while the run has credits of its own, a "+5c this run"
  pill sits beside the Runner's credit badge (hover: spendable only during
  this run, lost when it ends). The badge itself still shows only the pool,
  and the pill goes away with the run.
- **`AccessPanel`:** the trash-cost line counts them: "Trash cost 2c · you
  have 0c + 5c for this run" (`runnerCreditsLabel` in `lib/labels.ts`).
- **Run panel:** a blocked breaker's reason counts them the same way
  ("Breaking costs 2c and you have 0c + 1c for this run.").
- **Buttons** price the cost rather than what you have ("Pay 2c to trash",
  "Break 1 subroutine · 1c", "Pay 4 credits"), so they read the same when
  only the run's credits cover it. `labels.test.ts` covers this.

## Verification performed

`pnpm typecheck && pnpm lint && pnpm test` green across the whole monorepo
(engine + ai + web). `pnpm --filter @netrunner/web build` (the static
export) succeeds. `pnpm --filter @netrunner/web run e2e` (Playwright)
passes both specs in `apps/web/e2e/smoke.spec.ts`, now wired into CI after
the bot-vs-bot smoke job. Manual browser testing covered: Runner home →
game → draw → run → ice encounter → resolve → log/board update; Corp home →
game → hand rendering → install into a new remote → server rendering; the
new card picker overlay (see above).
Not covered by either automated or manual testing in this session: the
discard-to-hand-size / access-trash-decision prompts, a full game reaching
game-over in the live UI, and playing at Easy/Hard difficulty.
