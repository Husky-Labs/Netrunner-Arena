# Netrunner vs. AI — Build Specification

**Original v1 design spec** (2026-09-07). Target: a single-player, fully playable Netrunner
web app where a human plays either side against a competent AI opponent.

> **Reference, not instructions.** Read only the section you need; code comments cite it as
> "spec §N". §16 lists where the build differs (checked 2026-09-13), and the code and `docs/`
> describe what's actually built.

---

## 0. How to work on this

1. **Engine before UI.** The rules engine is the whole project. Do not build a single React
   component until `packages/engine` can play a complete legal game headless, bot vs. bot,
   with tests green.
2. **Rules are the spec, not this document.** Where this file and the Null Signal Games
   Comprehensive Rules disagree, the Comprehensive Rules win. Your first task is to read
   §5 (Turns), §6 (Runs), §7 (Accessing/Breaching) and §11 (Timing Structure Appendix)
   and encode §11's step lists literally as the engine's phase machine.
3. **Card text is the spec, not this document.** Never implement a card from memory or from
   my paraphrase below. Read the card's `text` field from the ingested JSON, then script it.
4. **Commit per milestone** (§13). Each milestone has an explicit exit test. Do not advance
   a milestone with a failing exit test.
5. **Ask before improvising rules.** If a rules interaction is genuinely ambiguous, write the
   question into `docs/RULES_QUESTIONS.md`, implement the most conservative reading, and
   flag it in the PR body — don't silently guess.

---

## 1. What we're building

A browser app that plays **Android: Netrunner** (Null Signal Games era) against a local AI.

- Human plays Corp **or** Runner; AI takes the other side.
- Card pool: **System Gateway only** (77 cards, codes `30001`–`30077`).
- AI: **rules-based heuristic bot**, deterministic, offline, no API key, runs in a Web Worker.
- Card presentation: **official card images from NetrunnerDB's CDN**, with a text-rendered
  fallback frame when an image fails to load or the app is offline.
- Runs entirely client-side. No accounts, no server, no database. Deployable as a static build.

### Non-goals for v1
- Multiplayer / online play (but the engine must be serializable and deterministic so this
  is addable later — see §3.4).
- Any card outside System Gateway.
- Deck import/export from NetrunnerDB decklist URLs (stretch, §14).
- Mobile-first layout. Desktop-first; must not be *broken* on tablet.

---

## 2. Sources of truth

| Thing | Source | Notes |
|---|---|---|
| Rules | https://rules.nullsignal.games/ — Comprehensive Rules **v26.03**, effective 02 March 2026 | Single HTML page. Sections 1–11. §11 is the timing appendix — the engine's phase machine comes from here. |
| Card data | `https://github.com/Null-Signal-Games/netrunner-cards-json` (formerly `NetrunnerDB/netrunner-cards-json`) | Vendor the **v1 format** files. `pack/sg.json` is the System Gateway card list; `cycles.json`, `packs.json` for metadata. |
| Card images | `https://card-images.netrunnerdb.com/v2/{size}/{code}.jpg` | Verified: `.../v2/medium/30001.jpg`. Sizes: `small`, `medium`, `large`. |
| Card reference / sanity check | `https://netrunnerdb.com/en/set/sg` | Human-readable set list. |
| Reference implementation | `https://github.com/mtgred/netrunner` (jinteki.net, Clojure, AGPL) | **Read for card-scripting patterns and rules edge cases only.** Do not copy code — the license is incompatible with what we're building. Treat it as documentation. |
| Product context | `https://nullsignal.games/products/system-gateway/` | System Gateway is free print-and-play; 77 new cards; includes two tutorial identities. |

### Legal / attribution constraints (non-negotiable)
- **Do not vendor card images into the repo.** Hot-link the NetrunnerDB CDN at runtime, cache
  in IndexedDB on the client. Card art is FFG/NSG IP that we have no right to redistribute.
- Card *text and stats* from `netrunner-cards-json` may be vendored (it is a community data
  repo); include its attribution and license file verbatim in `packages/data/THIRD_PARTY.md`.
  Check the repo's current `LICENSE` at ingest time and record what it says.
- Ship a footer + `ABOUT.md`: "Unofficial fan project. Android: Netrunner is © Fantasy Flight
  Games / Wizards of the Coast. Netrunner is currently developed by Null Signal Games. This
  project is not associated with, produced by, or endorsed by either." Link to
  nullsignal.games and encourage buying/donating for System Gateway.
- Never gate the app behind payment.

---

## 3. Architecture

### 3.1 Stack
- **TypeScript**, strict mode, `noUncheckedIndexedAccess: true`.
- **pnpm workspaces** monorepo.
- **Next.js (App Router)**, static export (`output: 'export'`). No server routes in v1.
- **React 19**, **Zustand** for UI state, **Tailwind** for styling.
- **Vitest** for tests. **Playwright** for a thin e2e smoke suite.
- No game logic in React. Ever.

### 3.2 Layout

```
netrunner/
  packages/
    data/          # card JSON ingest + generated typed card index
      scripts/ingest.ts
      src/cards.generated.ts
      THIRD_PARTY.md
    engine/        # PURE rules engine. zero deps beyond a seeded RNG. no DOM, no React.
      src/state/       # GameState types, zones, counters
      src/phases/      # turn / run / breach / access machines (from CR §11)
      src/actions/     # action types, legality, application
      src/effects/     # effect resolution, trigger queue, prompt system
      src/cards/       # one file per card script, registered by code
      src/index.ts     # public API (§3.4)
      test/
    ai/            # heuristic bot. depends on engine only.
      src/policy/corp.ts
      src/policy/runner.ts
      src/eval.ts
      src/worker.ts
  apps/
    web/           # Next.js app. depends on engine + ai + data.
  docs/
    RULES_QUESTIONS.md
    CARD_STATUS.md   # 77-row checklist, see §8
```

### 3.3 Hard dependency rule
`engine` may not import from `ai`, `web`, or anything with I/O. `ai` may not mutate state —
it returns an `Action`. The web app may not compute anything the engine could compute.
Add an ESLint `no-restricted-imports` rule enforcing this and a CI check.

### 3.4 Engine public API

```ts
export function newGame(setup: GameSetup): GameState;
export function legalActions(state: GameState, player: Side): Action[];
export function apply(state: GameState, action: Action): ApplyResult;
// ApplyResult = { state: GameState; events: GameEvent[]; error?: RuleViolation }

export function serialize(state: GameState): string;   // stable, versioned
export function deserialize(s: string): GameState;
export function view(state: GameState, forPlayer: Side): PlayerView; // hidden-info redaction
```

Requirements on this API:
- **Immutable.** `apply` returns a new state; never mutates its input. Use Immer or structural
  copying, but the contract is immutability.
- **Deterministic.** All randomness comes from a seeded PRNG stored *in* `GameState`
  (use a small xoshiro/mulberry32 implementation, not `Math.random`). Same seed + same
  action sequence = byte-identical state. This is what makes replay tests and AI search possible.
- **`legalActions` is exhaustive and authoritative.** The UI renders only what it returns;
  the AI chooses only from what it returns. If a thing is playable, it appears here. This is
  the single most important invariant in the codebase.
- **`view()` must actually redact.** The Runner's view contains no face-down Corp card
  identities, no HQ contents, no R&D order. The AI gets the same redacted view the human
  would — the bot is not allowed to cheat. (See §9.4.)

---

## 4. Data ingest

`packages/data/scripts/ingest.ts`:
1. Fetch (or read a vendored copy of) `pack/sg.json`, `packs.json`, `cycles.json` from
   `netrunner-cards-json` at a **pinned git SHA**. Record the SHA in the generated file.
2. Validate against a Zod schema. Fail loudly on unexpected fields — a schema drift should
   break the build, not silently produce a broken card.
3. Emit `cards.generated.ts`: a frozen `Record<CardCode, CardDef>` plus a discriminated union
   by `type_code`.
4. Assert exactly **77** cards, codes `30001`–`30077`, with the expected type/side distribution.
   Snapshot-test the whole index.

`CardDef` fields to carry through: `code`, `title`, `type_code`, `side_code`, `faction_code`,
`keywords`/`subtypes`, `cost`, `advancement_cost`, `agenda_points`, `strength`,
`memory_cost`, `trash_cost`, `base_link`, `influence_cost`, `deck_limit`,
`minimum_deck_size`, `influence_limit`, `text`, `flavor`, `quantity`.

**Card text markup**: `text` contains `[click]`, `[credit]`, `[trash]`, `[recurring-credit]`,
`[subroutine]`, `[link]`, `[mu]`, `[interrupt]` tokens and newlines. Write one renderer
(`<CardText/>`) that maps these to inline SVG icons. Do not strip them.

### The 77 System Gateway cards

Codes `30001`–`30077`. Composition confirmed from `pack/sg.json`:

- **Runner IDs (4):** `30001` René "Loup" Arcemont (Anarch), `30010` Zahya Sadeghi (Criminal),
  `30019` Tāo Salonga (Shaper), `30076` The Catalyst (tutorial, no ability, 30-card min).
- **Corp IDs (5):** `30035` Haas-Bioroid: Precision Design, `30043` Jinteki: Restoring Humanity,
  `30051` NBN: Reality Plus, `30059` Weyland Consortium: Built to Last,
  `30077` The Syndicate (tutorial, no ability, 30-card min).
- **Runner cards (`30002`–`30034`)**: Anarch, Criminal, Shaper, and neutral sets of
  event/hardware/program/resource.
- **Corp cards (`30036`–`30075`)**: HB / Jinteki / NBN / Weyland faction sets
  (1 agenda, 1 asset, 2 ice, 2 operations, 1 upgrade each) plus a neutral block of
  4 agendas, 1 asset, 3 ice, 1 operation.

Maintain `docs/CARD_STATUS.md` as a 77-row table: code | title | scripted? | tested? |
notes/edge cases. It is the project's real progress bar.

---

## 5. Game state model

### 5.1 Zones
Model zones explicitly; do not use loose arrays.

**Corp:** R&D (deck, ordered, face-down), HQ (hand), Archives (split: face-up pile and
face-down pile — this distinction is load-bearing, e.g. for Jinteki: Restoring Humanity),
Score Area, Servers.

**Runner:** Stack (deck), Grip (hand), Heap (discard, face-up), Score Area, Rig
(programs / hardware / resources), Set-aside/removed-from-game.

**Servers:** a `Server` is `{ kind: 'hq'|'rd'|'archives'|'remote', remoteId?: number,
ice: CardInstance[] /* index 0 = innermost */, root: CardInstance[] }`.
- Centrals always exist. Remotes are created on install and destroyed when empty
  (root empty *and* no ice) — check CR for the exact destruction timing.
- Ice ordering: store innermost-first and be consistent everywhere; a run approaches the
  outermost ice first. Write this convention in a comment at the type definition and never
  deviate.

### 5.2 CardInstance
Cards on the board are **instances**, not defs. `{ id: InstanceId, code: CardCode,
zone: ZoneRef, facedown: boolean, rezzed: boolean, counters: Counters, hostedOn?: InstanceId,
hosted: InstanceId[], flags: Record<string, unknown> }`.
- `Counters` is a typed record: `advancement`, `credit`, `virus`, `power`, `agenda`.
  Do not collapse these into one number — several System Gateway cards care about the type
  (virus counters and credit counters especially).
- **Hosting is a first-class relationship.** `Botulus` and `Tranquilizer` host on ice;
  `Pantograph`-style install effects and hosted-program interactions all depend on this.
  Model host/hosted links bidirectionally and maintain them on trash/derez/move.
- `InstanceId` must be stable and opaque. Never key UI off array index.

### 5.3 Player state
`{ credits, clicks, handSize (base 5), tags, badPublicity, brainDamage /* core damage */,
memoryUnits: {available, used}, link, identity: CardInstance, agendaPoints,
availableCredits: recurring/reserved pools }`.

**Credit pools matter.** Some effects supply credits usable only for a purpose (e.g. Overclock's
run credits, recurring credits on an installed card). Model payment as:
`pay(cost: Cost, context: PaymentContext) -> PaymentPlan | null`, where the plan draws from
general credits plus any *eligible* restricted pools. Do not model these as "just credits" —
you will have to rewrite it.

### 5.4 Win conditions (CR §1.7.2)
- A player with **7 or more agenda points** wins immediately.
- The Runner is **flatlined** (Corp wins) if they suffer more damage than cards in grip,
  or if at the start of their discard step their maximum hand size is below 0.
- The **Runner wins** if the Corp must draw from R&D and cannot because R&D is empty.
- Check win conditions as a continuous state check after every effect resolution, not only
  at phase boundaries.

### 5.5 Deckbuilding validation (CR §1.4)
Implement even though v1 ships preconstructed decks — the deckbuilder (§11) needs it.
- Deck ≥ identity's `minimum_deck_size`.
- ≤ 3 copies of any card by title (respect `deck_limit`).
- Out-of-faction influence ≤ identity's `influence_limit`.
- Corp agenda points required by deck size: 40–44 → 18–19; 45–49 → 20–21; 50–54 → 22–23;
  above 54 → 22–23 plus 2 per full 5 cards over 50.
- Neutral cards cost no influence. Agendas are faction-locked per the usual rules — confirm
  against CR §1.4 rather than assuming.

---

## 6. Phase machine

Transcribe CR §11 literally. The engine should have a named state for every step in the
appendix, and a test that walks each step list in order.

### 6.1 Corp turn (CR §11.2)
Turn begins (trigger "when your turn begins") → Corp gains **3 clicks** → **mandatory draw**
from R&D (not a click; if R&D is empty the Corp loses) → action phase → discard to max hand
size → turn ends.

### 6.2 Runner turn (CR §11.3)
Turn begins → Runner gains **4 clicks** → action phase → discard to max hand size → turn ends.

### 6.3 Basic actions
**Corp:** click for 1 credit; click to draw; click to install (asset/agenda/upgrade/ice —
ice into a server, one card per remote root except upgrades); click to advance an installed
card; click to trash a Runner resource **if the Runner is tagged** (costs 2 credits);
play an operation; click to purge virus counters (3 clicks).
**Runner:** click for 1 credit; click to draw; click to install (program/hardware/resource);
click to run a server; click to remove 1 tag (2 credits); play an event.
Scoring an agenda and rezzing/derezzing are not clicks — model them as their own action types
with their own timing windows.

### 6.4 Run (CR §11.4)
Phases, in order: **Initiation → Approach Ice → Encounter Ice → Movement → Success → Run Ends.**
- Initiation: Runner declares the attacked server; run begins; if ice protects the server,
  approach the outermost piece, otherwise go to Movement/approach-the-server.
- Approach Ice: "when approached" triggers; **the Corp may rez** ice (and non-ice cards) here;
  if the approached ice is rezzed → Encounter, else → Movement.
- Encounter Ice: "when encountered" triggers; Runner may use paid abilities (icebreakers) to
  break subroutines; then **resolve all unbroken subroutines in order**; then → Movement.
- Movement: ice is **passed** ("when passed" triggers); **the Runner may jack out here and
  only here**; then approach the next inward ice, or if none remain, approach the server → Success.
- Success: "when the run is successful" triggers; the Runner **breaches** the server.
- Run Ends: clean up run state, unbroken/broken markers, per-run effects.

Model "the run ends" as an event that can be raised from *any* phase (an ETR subroutine, a
card effect) and always routes to the Run Ends phase. Do not implement ETR as a return value —
it must interrupt correctly mid-subroutine-resolution.

Track on the run object: attacked server, current position (ice index), whether the run has
been declared successful/unsuccessful, per-run counters (`accessCountModifier`,
`rezCostModifier`, run credit pools), and which subroutines are broken.

### 6.5 Breach (CR §11.5) and access (CR §11.6)
Default access counts: **HQ** — 1 card chosen at random; **R&D** — the top 1 card; **Archives**
— all cards (face-down cards are turned face-up); **remote** — all cards installed there
(root + hosted, per the rules).
- Access modifiers (Docklands Pass, Jailbreak, Conduit, etc.) adjust the count for a specific
  server; implement as a stack of modifiers evaluated at breach time.
- R&D multi-access must access cards **in order from the top** and must not reveal R&D order
  in the Runner's `view()` beyond what was accessed.
- Access sequence per card: reveal to the Runner → "when accessed" abilities → if agenda, the
  Runner **may steal** it → else if it has a trash cost the Runner **may pay to trash** it →
  card returns to its previous position.
- Accessing is **not** the same as "in the Runner's possession". Traps (Urtica Cipher) resolve
  on access from wherever they were.

### 6.6 Triggers, prompts, and the interaction model
This is where naive implementations die. Build it properly on day one.

- **Effect queue**: effects resolve one at a time from a queue; each may enqueue more.
- **Trigger windows**: named windows (`turn-begins`, `run-successful`, `ice-encountered`,
  `card-accessed`, `agenda-scored`, `agenda-stolen`, `card-trashed`, `damage-dealt`,
  `tag-gained`, `run-ends`, `install`, `rez`, `purge`, …). Cards subscribe by window.
- **Simultaneous triggers**: the active player orders their own triggers; ties resolve
  active-player-first. Surface this as a prompt when more than one is pending.
- **Prompts are state, not callbacks.** When the engine needs a decision it sets
  `state.pendingPrompt = { player, kind, options, min, max, source }` and `legalActions`
  returns only the responses to that prompt. `apply` consumes the response and continues
  resolution. **No card script may ever `await` anything or take a callback.** This is what
  makes the engine serializable, replayable, and searchable by the AI.
- **Optional abilities and cost payment** are prompts too ("Pay 2[credit] to trash Spin Doctor?").
- Implement `interrupt`/replacement effects as a distinct, higher-priority window; several
  System Gateway cards replace or modify events rather than trigger on them.

---

## 7. Card scripting

### 7.1 One file per card
`packages/engine/src/cards/30046-diviner.ts` exporting a `CardScript` registered in a map
keyed by card code. A card with no scripted behavior (pure stats) registers nothing.

```ts
interface CardScript {
  code: CardCode;
  // static/continuous effects (strength mods, MU, hand size, cost changes)
  statics?: StaticEffect[];
  // triggered abilities keyed by window
  triggers?: TriggeredAbility[];
  // player-activatable abilities (click, credit, trash, [trash]-self abilities)
  abilities?: ActivatedAbility[];
  // ice only, in printed order
  subroutines?: Subroutine[];
  // agenda "when scored", ice "when rezzed", etc. are just triggers
  onInstall?: Effect;
}
```

### 7.2 Effects are data
Effects must be plain serializable descriptions the engine interprets — `{ kind: 'gainCredits',
amount: 4 }`, `{ kind: 'netDamage', amount: 2 }`, `{ kind: 'endTheRun' }`,
`{ kind: 'choose', options: [...] }` — not arbitrary closures. Composite effects
(`sequence`, `optional`, `ifThen`, `repeat`, `chooseOne`) cover the rest.
Amounts may be `number | Formula`, where a `Formula` is a small serializable expression
evaluated against state (needed for cards that scale with counters, agendas scored this turn,
credits held, etc.).

### 7.3 Engine capabilities the System Gateway pool requires

Build these primitives; each has multiple cards depending on it. **Confirm every card's exact
behavior against its `text` field before scripting — the examples below are orientation, not text.**

| Capability | Notes | Example cards to check |
|---|---|---|
| Icebreakers: break subroutines, pump strength, subtype restrictions | The paid-ability window during Encounter Ice. Break costs may be per-sub or multi-sub. | Cleaver, Buzzsaw, Carnivore, Carmen, Marjanah, Echelon, Unity, Mayfly |
| Virus counters + purge | Corp's 3-click purge removes them. Several cards accumulate and spend them. | Botulus, Leech, Fermenter, Conduit, Cookbook, Tranquilizer |
| Credit counters on installed cards | Distinct from the general pool; "take credits from" actions. | Nico Campaign, Regolith Mining License, Telework Contract, Smartware Distributor, Pennyshaver |
| Advancement counters, incl. on non-agendas | Advanceable ice and assets; "advanced this turn" tracking. | Urtica Cipher, Clearinghouse, Pharos, Seamless Launch |
| Traps / on-access effects from unrezzed cards | Must fire during access, before trash decision. | Urtica Cipher |
| Tags: gaining, removing, tag-conditional effects | Corp trashing resources requires a tag. | Funhouse, Ping, Public Trail, AMAZE Amusements, Tomorrow's Headline, Retribution, NBN: Reality Plus |
| Damage: net, meat, core | Flatline check; core damage reduces max hand size permanently. | Neurospike, Diviner, Karunā, Tithe, Orbital Superiority, Clearinghouse |
| End-the-run from card abilities, not just subroutines | Must interrupt correctly. | Anoetic Void, Manegarm Skunkworks |
| Bioroid "spend [click] to break" | A break method that costs clicks, usable only by the Runner during encounter. | Ansel 1.0, Brân 1.0 |
| Derez / rez-cost modification | Modify rez cost for the duration of a run. | Tranquilizer, Tread Lightly |
| Search R&D / the stack, then shuffle | Tutoring with a reveal-and-shuffle sequence. | Mutual Favor, Malapert Data Vault |
| Move cards between Archives and R&D / HQ | Archives face-up vs face-down state matters. | Spin Doctor, Longevity Serum, Haas-Bioroid: Precision Design |
| Extra accesses / multi-access, per server | Stack of access-count modifiers resolved at breach. | Docklands Pass, Jailbreak, Conduit |
| Run-scoped credit pools | Credits usable only during this run. | Overclock |
| Memory units and MU modification | Rig install legality depends on it. | DZMZ Optimizer, T400 Memory Diamond |
| Max hand size modification | Interacts with the flatline rule. | Superconducting Hub, T400 Memory Diamond, HB: Precision Design |
| Draw modification | "The first time you draw each turn, draw 1 more." | Verbal Plasticity |
| Rearranging / swapping installed ice | Moving an installed card between servers mid-run. | Tāo Salonga |
| "Opponent chooses" effects | The *other* player gets the prompt. | Wildcat Strike |
| On-score / on-steal triggers for both players | Score area entry is a trigger window for both sides. | Send a Message, Tomorrow's Headline, AMAZE Amusements, Pantograph, Malapert Data Vault, Longevity Serum |
| Scoring restrictions | "You cannot score another agenda this turn" style locks. | Luminal Transubstantiation |
| Trash costs and Corp-card trashing on access | Runner pays trash cost; identity may trigger off it. | René "Loup" Arcemont, all trashable Corp cards |
| Ice strength modification, conditional on server | "+2 strength while protecting a remote." | Palisade, Leech |
| Credit-threshold conditional subroutines | Subroutine effect depends on a player's credit total. | Whitespace |
| Free rez as an effect | Rezzing outside the normal window, ignoring cost. | Send a Message |
| Tutorial identities with no abilities | 30-card minimum deck, no ID power. Use for the tutorial/easy mode. | The Catalyst, The Syndicate |

### 7.4 Card test convention
Every scripted card gets `packages/engine/test/cards/300xx.test.ts` with at least:
one test that the ability fires and produces the right state delta; one test of its
"nothing happens" / cost-cannot-be-paid path; one test of an interaction with another
System Gateway card where the text implies one. Use a `TestGame` builder that sets up
arbitrary board states directly (`buildState({ corp: { hq: [...], servers: [...] }, ... })`)
rather than playing games out to reach a position.

---

## 8. Decks shipped in v1

Preconstructed, no deckbuilder required to start playing.

1. **Tutorial:** The Catalyst (Runner) vs. The Syndicate (Corp) — the System Gateway starter
   decks, 30 cards each, no identity abilities. This is the default first game and the
   AI's easiest matchup. Reproduce the official starter decklists.
2. **Standard:** one deck per faction identity (3 Runner + 4 Corp), built from the System
   Gateway deckbuilding pack, legal under CR §1.4. If official sample lists exist on
   nullsignal.games ("Getting Started: Sample Decklists"), use those and cite them; otherwise
   build reasonable lists and mark them as ours in `docs/DECKS.md`.

Deck definitions live in `packages/data/src/decks.ts` as `{ id, name, side, identity,
cards: Record<CardCode, number>, source }` and must pass deckbuilding validation in a test.

---

## 9. The AI opponent

### 9.1 Shape
A **heuristic bot**: a weighted evaluator plus tactical policies, with shallow search (e.g.
looking at the opponent's likely replies) allowed where it measurably helps. Given a
redacted `PlayerView` and the `legalActions` list, it scores each action and returns the
best one.

```ts
interface Bot {
  chooseAction(view: PlayerView, actions: Action[], difficulty: Difficulty): Action;
}
```

Hard requirements:
- **Only sees `view(state, botSide)`.** No peeking at the opponent's hand, R&D order, or
  face-down cards. Enforce with a test that mutates hidden zones and asserts the bot's chosen
  action is unchanged.
- **Only returns actions from the provided list.** Assert this in a wrapper; a bot returning
  an illegal action is a crash, not a warning.
- Runs in a **Web Worker**. Target < 300 ms per decision; hard cap 2 s then fall back to the
  greedy choice.
- Deterministic given (view, actions, difficulty, seed). Bot RNG is seeded separately from
  game RNG so replays are stable.

### 9.2 Evaluation function
`eval(view) -> number` from the bot's perspective, a weighted sum of features. Keep all
weights in a single exported `WEIGHTS` object so they're tunable and testable.

**Corp features:** agenda points scored; agenda points the Runner has; credits (with
diminishing returns); cards in HQ; number of rezzed ice, weighted by which server they
protect; whether a scoring remote exists that the Runner probably cannot break through
(this is the central Corp concept — implement `remoteIsSafe(view, serverId)` as an explicit
function estimating the Runner's cost to get in vs. their credits); agendas stuck in HQ
(a liability); Runner tagged; Runner's rig strength; R&D cards remaining (decking is a loss).

**Runner features:** agenda points; credits; breaker coverage (do I have an answer to each
rezzed ice subtype the Corp has shown?); economy engine installed; cards in grip vs. damage
risk (flatline distance is a large negative near zero); number of unrezzed cards in remotes
(potential agendas); estimated cost to run each server; tags held (negative, scaled by the
Corp's ability to punish).

### 9.3 Policies
Layer explicit tactical rules on top of the evaluator; a pure evaluator plays badly here
because of hidden information.

**Corp policy sketch**
- Turn shape: mandatory draw → decide between *build*, *score*, and *punish*.
- Never install an agenda in an unprotected remote unless it can be scored this turn (fast
  advance) or is a deliberate bait play at higher difficulty.
- Rez decisions during a run: rez when the subroutines meaningfully threaten the Runner given
  their known rig and credits, and the rez cost is affordable without wrecking the next turn.
  Do not rez ice the Runner can trivially break unless it taxes them usefully.
- Ice assignment: protect R&D and the scoring remote first; HQ next; Archives only when
  the Runner is actively exploiting it.
- Track "score windows": if the Runner is poor / tapped out (few credits, low clicks left,
  no breaker for the remote's ice), install-and-advance.
- Use traps and never-advance lines only at Hard difficulty.

**Runner policy sketch**
- Turn shape: check for a "must run" (an agenda is about to be scored from a remote; the Corp
  is at 5–6 points) → otherwise build economy and rig, then run efficiently.
- Run valuation: for each server, `expectedValue(server) - expectedCost(server)`. Expected
  value for R&D scales with agenda density in the remaining deck; for HQ with agenda density
  in HQ (estimable from cards drawn and agendas seen); for a remote, high if a card has been
  advanced or has sat there.
- Do not run into ice it cannot break when the known subroutines are lethal (flatline check
  first, always — this is a hard gate, not a weight).
- Jack out in the Movement phase when the remaining ice is unaffordable.
- Trash Corp assets when the trash cost is below the estimated value of leaving them up
  (Regolith/Nico-style economy assets are high priority).

### 9.4 Difficulty tiers
- **Easy** — greedy on the evaluator, no bluffing, always rezzes affordable ice, never uses
  traps, tolerates known-bad runs. Intended to be beatable by a first-time player.
- **Normal** (default) — full policies above, 1-ply lookahead using `apply` on the bot's own
  candidate actions (legal because the engine is pure and deterministic), no hidden-info
  modeling beyond simple counting.
- **Hard** — adds: tracking what the opponent has *seen* (an explicit `opponentKnowledge`
  model), bluffing (installing non-agendas in a scoring remote), trap usage, and
  credit-denial timing.

Never let the bot cheat to increase difficulty. If Hard isn't hard enough, that's a tuning
task, not a license to read hidden state.

### 9.5 Bot-vs-bot harness
`pnpm sim --games 500 --seed 1 --corp normal --runner normal` runs headless games and reports:
crash rate (must be 0), illegal-action rate (must be 0), average game length in turns,
win rate by side, and the distribution of win conditions. Wire this into CI as a nightly job
with a 200-game smoke run in the PR job.

---

## 10. UI

Desktop-first, dark cyberpunk-adjacent but restrained — readability over neon.

### 10.1 Board layout
- **Orientation:** the human player's own side is always at the bottom of the screen and the
  opponent's side always at the top — not a fixed Corp-top/Runner-bottom split, so this holds
  whichever side the human plays. Presentation follows a digital card game table (MTG Arena):
  one full-window table with no side panels, no header and no scrolling. Each half of the
  table sizes its own cards to fit what's on it, shrinking as it fills.
- **Corp:** servers (remotes, then HQ, R&D, Archives, left→right) are columns with the root
  end at the Corp's edge of the table — for centrals, that server's own pile (hand, deck,
  discard) with a count — and ice lying sideways, stacked *outward* toward the Runner. Rezzed
  ice shows its image; unrezzed ice shows a card back with its rez cost hidden. Each server has
  a Run control at its Runner-facing end.
- **Runner:** rig as one row of labeled groups — programs, hardware, resources, left→right —
  set against the middle of the table, facing the Corp's ice. Stack and Heap are piles beside
  the turn controls.
- **Hands:** the viewer's own hand fans along the bottom edge, partly off-screen, rising into
  full view on hover; the opponent's hand peeks in face down from the top edge with a count.
- **Players:** each identity is an avatar (portrait, credits as the headline number, click
  pips, chips for agenda points, tags, MU, link, bad publicity) at its own edge of the table.
- **Turn controls:** a bottom-right cluster — basic click actions as labeled buttons (also
  reachable by clicking the credit badge or the draw pile) and one big contextual button: End
  Turn, Continue during a run, Don't rez for the Corp. During the opponent's turn it carries a
  paced, skippable readout of what the AI is doing; cards the AI plays, installs face up, rezzes
  or scores are also briefly shown large mid-table.
- **Runs:** a center stage over the opponent's half (phase, the current ice enlarged with its
  subroutines, icebreaker actions) while that half's cards slide aside; a dashed connector runs
  from the Runner to the attacked server, and non-attacked servers / the opponent's hand dim.
- **Inspection:** hovering or focusing any face-up card shows it large at the screen edge; a
  click opens the card's contextual menu. The full event log lives in a drawer opened from the
  table's corner menu, alongside rewind and quit.

### 10.2 Cards
- Image: `https://card-images.netrunnerdb.com/v2/{size}/{code}.jpg`, `medium` in hand and on
  board, `large` in the zoom overlay. `loading="lazy"`, `referrerPolicy="no-referrer"`.
- Cache fetched images in IndexedDB keyed by `{code}-{size}`; serve from cache first. Prefetch
  the 77-card set on first load behind a "preload card images" toggle (default on).
- **Fallback frame is mandatory.** On image error or offline, render a text card from
  `CardDef`: title, cost, type/subtypes, strength/MU/trash cost, and `<CardText/>`. The app
  must be fully playable with zero images loaded.
- Hover/focus shows a large zoom panel. Keyboard accessible.

### 10.3 Interaction
- The UI renders affordances **only** from `legalActions`. An illegal action must be
  unclickable, not merely rejected.
- Clicking a card shows its available actions in a small contextual menu (install, play,
  advance, rez, trash, use ability) — one menu component driven by the action list. Exception:
  while a run is active, an icebreaker's actions (pump/break) surface inline in the run's own
  status view instead of the generic contextual menu, since that view already owns the context
  column for the duration of the run.
- **Prompts** render as a bottom-center bar (not a blocking modal) showing the prompt text,
  its source card, and the option buttons, with the board still visible and inspectable.
  Exception: a successful access is the payoff moment of a run, so it gets its own centered,
  larger presentation (the accessed card, revealed, with only its own legal actions) rather
  than the routine bottom bar — safe to be a full overlay here specifically, since the engine's
  own `legalActions` returns nothing but that prompt's options while any prompt is pending, so
  there's nothing else on the board to keep clickable underneath it.
- **Encounter UI**: during Encounter Ice, list the ice's subroutines with break state; clicking
  an icebreaker's break ability shows which subs it can break and the cost; unbroken subs are
  highlighted before they resolve, and their resolution is animated one at a time with a
  short, skippable delay so the player can follow what happened.
- **Run confirmation**: warn (once, dismissible per game) before a run the engine can see is
  potentially lethal — but never block it.
- Undo: not in v1 for the live game. Do provide **"rewind to the start of this turn"** in a
  practice mode, implemented by replaying the action log from a snapshot.

### 10.4 Other screens
- **Home**: New game → choose side, opponent difficulty, deck for each side, seed (optional,
  advanced).
- **Tutorial mode**: the starter decks plus a scripted overlay of tips keyed to game events
  (first run, first agenda scored, first encounter, first tag). Content in a data file, not
  hardcoded in components.
- **Rules reference drawer**: a searchable summary of the timing structures and key terms,
  linking out to the Comprehensive Rules with section anchors.
- **Game over**: win condition, final board, full log, "rematch with same decks", and a
  copyable seed + action log for bug reports.

### 10.5 Accessibility & quality bar
- Full keyboard navigation of all actions; visible focus rings.
- Never encode information in color alone (rezzed/unrezzed, broken/unbroken subs get icons
  and text too).
- Respect `prefers-reduced-motion` — skip animations, keep the state changes.
- All card text readable at 100% zoom on a 1280×800 viewport.

---

## 11. Stretch (only after §13 M6 is green)
Deckbuilder UI over the System Gateway pool with live legality validation; NetrunnerDB
decklist import by URL/ID; local match history; the LLM-driven opponent mode; a second
card set. Do not start any of these early.

---

## 12. Testing

1. **Card tests** — §7.4. All 77 cards. This is the bulk of the suite.
2. **Timing conformance tests** — one test per step list in CR §11, asserting the engine
   passes through the exact named phases in the exact order, including the windows where
   each player may act.
3. **Rules scenario tests** — a `scenarios/` directory of hand-written positions covering:
   flatline by net damage during a run; Corp decking out; scoring from 6 to 7 points;
   jack-out legality (allowed only in Movement); trap on access from a remote; purge removing
   virus counters mid-turn; access-count modifiers stacking; run ended mid-subroutine.
4. **Property tests** (fast-check) over random legal games: credits ≥ 0; clicks ≥ 0 and
   ≤ allotment; MU used ≤ available; every `InstanceId` in exactly one zone; no card
   duplicated across zones; serialize→deserialize→serialize is stable.
5. **Replay/golden tests** — store `{seed, actions[]}` for a set of recorded games; the test
   replays them and compares a hash of the final state. These catch unintended rules changes.
6. **AI harness** — §9.5, gated in CI.
7. **e2e smoke** (Playwright) — start a game, play three turns as Runner including a run with
   an encounter, assert the log and board update. Not a rules test; a wiring test.

Coverage target: ≥ 90% statements in `packages/engine`. Coverage is a floor, not the goal —
the card checklist in `docs/CARD_STATUS.md` is the real measure.

---

## 13. Milestones

| # | Deliverable | Exit test |
|---|---|---|
| **M0** | Repo, workspaces, TS strict, lint/test/CI, import-boundary rule | `pnpm build && pnpm test` green on an empty suite; CI runs on push |
| **M1** | Data ingest → `cards.generated.ts` | Snapshot test asserts 77 cards, codes 30001–30077, correct type/side counts |
| **M2** | State model, zones, serialization, seeded RNG, `view()` redaction | Property tests 4 + serialization stability pass; a redaction test proves hidden zones are absent from the opposing view |
| **M3** | Turn machine + all basic actions, no cards scripted | Two "do nothing but click for credits and draw" bots play 100 games to a decking-out win with zero illegal actions |
| **M4** | Run/breach/access machine, ice with subroutines, icebreakers | Timing conformance tests (§12.2) pass; a scripted scenario runs through 2 ice, breaks one, is ended by the other, and breaches R&D correctly |
| **M5** | All 77 cards scripted + tested | `docs/CARD_STATUS.md` fully checked; card suite green |
| **M6** | Heuristic bot, both sides, 3 difficulties, Worker harness | 500 bot-vs-bot games: 0 crashes, 0 illegal actions, games end in < 40 turns, neither side above ~70% win rate at Normal |
| **M7** | Full UI, tutorial mode, images + fallback, a11y pass | Playwright smoke green; a human can play a complete game both sides; app fully playable with images blocked |

---

## 14. Definition of done for v1

- A person can open the app, pick a side and a difficulty, and play a complete, rules-correct
  game of System Gateway Netrunner against the AI, start to finish, without the engine ever
  entering an illegal state or the UI ever offering an illegal action.
- All 77 cards behave per their printed text.
- The app works offline after first load (text fallback for images).
- `pnpm test` is green; the bot-vs-bot harness reports zero crashes over 500 games.
- `docs/CARD_STATUS.md`, `docs/RULES_QUESTIONS.md`, `ABOUT.md`, and
  `packages/data/THIRD_PARTY.md` are complete and accurate.

---

## 15. Known risks

- **Timing/trigger system is the make-or-break.** If prompts are implemented as callbacks or
  `await`, the engine cannot be serialized, replayed, or searched, and the AI and the tests
  both become impossible. Get §6.6 right before scripting a single card.
- **Ice ordering and hosting** are the two most common sources of subtle bugs. Fix a
  convention, document it at the type, and test it.
- **Hidden information leaking into the AI** is easy to do by accident and makes the game feel
  unfair without any visible error. The redaction test in M2 and the invariance test in §9.1
  are what catch it.
- **Card image hot-linking** depends on a third-party CDN we don't control. The text fallback
  is not a nice-to-have; it is the app's guarantee that it keeps working.

---

## 16. Where the build differs from this spec (2026-09-13)

The sections above are the original target. This list is where the build currently differs,
checked against the code on 2026-09-13.

### Done differently

- **§4 `<CardText/>`:** credit tokens read as text ("9c") rather than an icon.
- **§5.3 Credit pools:** there's no general `pay(cost, context) → PaymentPlan`. Overclock's
  run-only credits are `RunState.runCredits`, which `payRunnerCredits`
  (`packages/engine/src/actions/costs.ts`) spends before the pool. Recurring-credit pools
  aren't modeled.
- **§8 / §10.4 Decks:** the decks, `validateDeck` and `docs/DECKS.md` are built. The home
  screen has no separate deck choice: each identity plays one deck. The official Corp
  starter deck is 34 cards rather than 30, and the starter game plays to 7 agenda points
  rather than the Learn to Play guides' 6.
- **§7.2 Effects:** effects are data, as specified, but there's no `Formula` type or
  `optional`/`repeat`/`chooseOne` combinators. Scaling amounts are specific effect kinds
  (e.g. `netDamagePerSelfAdvancementCounter`), decisions are `choice` (between outcomes) and
  `chooseCards` (which cards), and a costless "may" usually just happens
  (`docs/RULES_QUESTIONS.md`).
- **§9.1 Bot interface:** `chooseAction(state, side, actions, difficulty, botRng, bonus?)`
  takes the full state but scores only `view()` output; `packages/ai/test/noCheat.test.ts`
  enforces that. It runs on the main thread with no time cap: a decision takes well under
  50 ms, and reading the clock would let a slow machine pick a different move from the same seed.
- **§9.4 Difficulty:** Easy uses a simpler evaluator. Hard differs from Normal only by
  dropping the Corp's unprotected-agenda gate; there's no `opponentKnowledge` model, bluffing
  or trap play.
- **§10.3 Interaction:** a long list of card choices that aren't on the table opens a
  full-screen card picker instead of the bottom bar, and choosable cards on the table can be
  clicked directly. Rewind to the start of the turn is in every game (⚙ menu), not a separate
  practice mode.

### Not built yet

- **§6.6:** no prompt for ordering simultaneous triggers (they resolve in a fixed order), and
  no distinct interrupt/replacement window.
- **§9.1:** the AI runs on the main thread, not in a Web Worker.
- **§9.5:** CI runs the 200-game smoke sim; there's no nightly 500-game job.
- **§10.2:** no IndexedDB image cache or preload toggle, so §14's "works offline after first
  load" holds only through the text fallback.
- **§10.4:** no tutorial mode (so M7's exit test isn't fully met), no rules reference drawer,
  and game over has a copyable seed but no action-log export.
- **§12:** no `scenarios/` directory (§12.3) or golden replay tests (§12.5). Engine coverage
  is collected but the 90% floor isn't enforced. Property tests
  (`packages/engine/test/state/invariants.property.test.ts`) and timing conformance tests
  (`packages/engine/test/phases/timingConformance.test.ts`) exist.

### Decisions

- **Search is allowed (2026-09-13).** §9.1 originally said "not a search". It now allows
  shallow search where it measurably helps, as long as the bot still sees only its own
  redacted view, chooses only from `legalActions`, and stays within §9.1's time limits.
