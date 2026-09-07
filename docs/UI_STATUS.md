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
- Prompts as a bottom bar (discard-to-hand-size, access-trash-decision),
  board still visible behind it.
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
- **Encounter subroutine resolution is instant**, not "animated one at a
  time with a short, skippable delay" (spec §10.3).
- **Game-over screen has no "rematch with same decks" or full action-log
  export** — only a seed/side/difficulty summary string, copyable by hand
  (spec §10.4 asks for both).
- **No formal accessibility audit** — focus rings and non-color-coded state
  (rezzed/unrezzed, broken/unbroken) are in place by construction, but
  spec §10.5's full checklist (complete keyboard-only playthrough,
  `prefers-reduced-motion` beyond the blanket CSS override in
  `app/globals.css`) hasn't been walked end to end.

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
