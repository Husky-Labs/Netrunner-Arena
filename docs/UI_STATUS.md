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
- **Game-over screen has no "rematch with same decks" or full action-log
  export** — only a seed/side/difficulty summary string, copyable by hand
  (spec §10.4 asks for both).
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

## Verification performed

`pnpm typecheck && pnpm lint && pnpm test` green across the whole monorepo
(engine + ai + web). `pnpm --filter @netrunner/web build` (the static
export) succeeds. `pnpm --filter @netrunner/web run e2e` (Playwright)
passes both specs in `apps/web/e2e/smoke.spec.ts`, now wired into CI after
the bot-vs-bot smoke job. Manual browser testing covered: Runner home →
game → draw → run → ice encounter → resolve → log/board update; Corp home →
game → hand rendering → install into a new remote → server rendering.
Not covered by either automated or manual testing in this session: the
discard-to-hand-size / access-trash-decision prompts, a full game reaching
game-over in the live UI, and playing at Easy/Hard difficulty.
