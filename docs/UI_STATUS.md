# UI status

`apps/web` is Next.js 15 (App Router, static export) + React 19 + Zustand + Tailwind + framer-motion. No game logic lives in React: every state change goes through `@netrunner/engine` (`legalActions`, `apply`, `view`) and every AI move through `@netrunner/ai`. `lib/store.ts` holds the `GameState` and drives both; `lib/playback.ts` paces what reaches the screen.

This page says what the app does and which file owns it. Exact sizes, delays and durations live in the code (and its tests), not here.

## Screens

- **Home** (`HomeScreen`): a character-select screen — Runner on the left, Corp on the right, each showing its identity's card, ability, flavour and deck over a roster of every identity for that side (`identityRoster`, starter first). Picking one retints that whole half with its faction colour (`lib/factions.ts`). The centre column holds which side you play, the AI's difficulty (labelled for whichever side the AI takes), an optional seed and Jack in, and a How to play button. On a narrow window (below `lg`) everything stacks and the page scrolls, in reading order: which side you play, the Runner, VS, the Corp, then the AI, seed, Jack in and How to play. Starts at the last game's choices. Jack in plays a four-beat transition (`lib/jackIn.ts` times the handoff, `.home.jacking` in globals.css draws it) and the table takes over once the screen is covered; with reduced motion it's a short fade and the wait shortens to match. The display face is `next/font`'s Chakra Petch, self-hosted and used only here; the table keeps the system stack.
- **Saved game** (`lib/savedGame.ts`): the game in progress is saved to `localStorage` after each action, rewind and game start. Reopening the page resumes it, replaying the AI's reply identically. Leaving mid-game asks first. The save is removed on game over or Quit.
- **Table** (`app/page.tsx`): one full-window table modeled on MTG Arena, with no side panels and no page scroll. Your side is always at the bottom.
- **Game over** (`GameOverScreen`): after the last run result plays. How the game was won, the score, Rematch, Review the table, New game, and a copyable seed/side/difficulty string. Hidden cards are then shown (the engine's `revealedView`), except R&D and the Stack.

## The table

- **Top band:** the opponent's readout, their hand face down (`HandPeek`), and `TableMenu`: ? (glossary), History (log), ⚙ (How to play, card key, turn recap, hints, AI speed, Rewind, Quit). Rewind confirms first and goes back to the start of your latest turn; the AI replays the same from there. Nothing limits rewinds.
- **Corp half** (`ServerRow` → `ServerTile`): a column per server (remotes, HQ, R&D, Archives), root at the Corp's edge, ice toward the Runner, a Run button at the Runner's end.
- **Runner half** (`RigArea`): programs, hardware and resources in labeled groups.
- **Bottom band:** your readout, your hand (`HandFan`), piles (`Piles`) and `TurnControls`.
- **Sizing** (`lib/tableLayout.ts`): both halves draw cards at the largest size where both fit, so the table shrinks as it fills; bands, hand and readouts scale with the window. On a row too wide even at the smallest size, that row scrolls sideways with ‹ › buttons.
- **Phones** (`tableMetrics`' `compact` and `short`): on a narrow window (a phone held upright) the turn controls become one row, then your readout with your Runner piles, then your hand across the full width; a selected hand card stays in the fan (its menu shows it large), the menu starts below the top band, an opponent Runner's piles move into their half, and the run scene's side panel goes under the tunnel. Five or more servers still scroll sideways on a phone.
- **Portrait only on phones** (`RotateToPortrait`, `PORTRAIT_ONLY_QUERY` in `lib/portraitOnly.ts`): a phone held sideways (a touch screen in landscape no taller than a phone's) sees "Best played in portrait" over everything, with no way past it. The app stays mounted underneath, hidden, so turning back carries on where you were. iPads and desktop windows don't get it. A short desktop window still gets `short`'s smaller hand cards, readouts and turn buttons, and a run there also covers the top band.
- **Touch** (`lib/touch.ts`, `lib/cardHover.ts`): a long press does what hovering does: shows a card large, or opens a tip, without pressing the button underneath. A tap does it too on things that aren't buttons (a stat tile, an opponent's card, a portrait). On a phone a card shown large goes over the turn controls and dims the table. The next touch elsewhere puts it away, and does nothing else.
- **Readouts** (`PlayerAvatar`): portrait, credit badge, stat tiles (clicks, agenda, MU/tags/link for the Runner, bad publicity/tags for the Corp), scored agendas, and an Overclock pill. Warnings (tags, bad publicity) are red. Every element has a tip (`Tip`, wording in `lib/glossary.ts`) ending in "Learn more", which opens the glossary.
- **Cards** (`CardView`): NetrunnerDB images, a text card if the image fails, a card back when hidden. Token pills, hosted-card badges, and an icebreaker's current strength. Hovering or keyboard focus shows the card large (`HoverZoom`) with a key (under the card on a phone) of what its stats, types and keywords mean (`CardKeyPanel`, built by `lib/cardKey.ts`). K or the ⚙ menu toggles the key (`lib/preferences.ts`).

## Acting

- **Cards:** clicking a card opens `ActionMenu` with its legal actions; cards with one glow. Installs with several places open a list of places. A short guard after opening ignores clicks, so a double-click can't take an action. Hovering an install marks where it lands or what it trashes (`TargetReticle`, `lib/targetCallout.ts`). Button text and costs come from `lib/labels.ts`.
- **Basic actions** (`TurnControls`, tips in `lib/controlTips.ts`): labeled buttons, plus clicking your credit badge (gain a credit) or your deck (draw). End Turn spends leftover clicks on credits and needs a second click. A Corp with a scorable agenda after its last click is asked to score or end.
- **Discard piles** (`DiscardPileButton` → `PileViewer`): Heap and Archives open a full-screen grid, newest first; Archives' face-down cards are backs for the Runner.
- **Prompts** (`PromptBar`): a bottom bar. Choosable cards glow on the table or are drawn in the bar; many off-table choices open `CardPicker`. Clicking a hand card during a prompt only picks it; the bar lists the picks and its button commits them. A discard to hand size or Carnivore's cost needs every owed card picked; a choice from HQ (Sprint, Hansei Review, Longevity Serum) commits up to what it may still take. A trash decision on access opens `AccessPanel`. A run result on screen moves aside while a prompt is up.
- **Runs** (`RunScene` → `RunTunnel`, `EncounterView`, `RunRig`): a run covers the table. The table zooms into the attacked server (`lib/useRunZoom.ts`), and its ice stands as gates in a tunnel the camera moves through (`lib/runCamera.ts`), with a progress track and step strip above. The side panel lists the current ice's subroutines. The rig row shows breakers with their strength, break and boost buttons, and why they can't act. The Corp rezzes from the gate or the server plate. The footer holds Continue / Jack out / Do not rez / Let them in, shown only when the decision is yours. A run on an iceless server skips straight to the server (`startsIcelessRun`). The AI's run steps wait for the camera.
- **Lethal-run warning:** once per game, before a run into known damage larger than the grip that no installed icebreaker could break (the engine's `knownIceDamage`); it doesn't block.
- **Keyboard:** everything with a tip or an action is a tab stop, top band first, then your side, then prompts and the run scene. Escape closes one layer at a time. Cards with nothing to click are images named for what you can see; prompt options have distinct names (`promptOptionLabels`).

## Feedback

- **AI turn** (`TurnBanner`, `AiReveal`, `TurnRecap`, pacing in `lib/aiPacing.ts`): a turn banner, then one move at a time with a caption and a highlight on the card, and Skip. Each kind of move holds the screen for its own time, scaled by AI speed (⚙). At the end, a recap of what it did, which can be turned off. The banner and recap wait for a run result still on screen. `Toasts` show the opponent's actions during a run; otherwise they go to a screen-reader live region.
- **Subroutines** reveal one at a time (`continueEncounter`/`skipSubroutineReveal` in the store); the engine resolves them in one `apply`.
- **Run results** (`RunResult`, `lib/runBeats.ts`): accessed cards fly out, are stamped (stolen, trashed, stays) with any damage they did, and move to where they end up, then a banner gives the outcome. Your own run's cards wait for you to dismiss them; the AI's time out, pausing while hovered. AI playback waits for them.
- **Scoring** (`ScoreMoment`, `lib/scoreMoment.ts`): a score or steal shows the points mid-table, traces them to the scorer's Agenda tile, then counts them. It shares the run-result queue; Escape skips it.
- **Log** (`HistoryDrawer`, `describeEvent` in `lib/eventText.ts`): events newest first, one sentence each, with time and turn. Card names follow your current view.
- **Glossary** (`GlossaryDrawer`, `lib/glossary.ts`): every term in plain words, grouped, searchable by name, alias or text. Opened from a tip, it jumps to that term.
- **How to play** (`HowToPlay`, text in `lib/firstGame.ts`): five steps, stepped through with Back/Next or the arrow keys, each with its glossary links beside a looping example acted out by starter-deck cards (`HowToPlayExample`). Opens from a glowing button on the home screen, the ⚙ menu or a hint.
- **First-game hints** (`FirstGameHint`, `currentHint` in `lib/firstGame.ts`): a small card at the table's left edge saying what to do now (your turn, a run, defending a run, an installed agenda). None while a prompt is up, or on a phone while the AI's turn recap is. On a phone it folds to its tab, at the top right, while a card menu, a run or its result is up. It takes no input beyond itself and nothing waits for it; Hide folds it to a small tab when it's over a card you want. "Got it" retires that hint; "No more hints" or the ⚙ switch turns them off, and turning them back on starts them over (`lib/helpStore.ts`, remembered in `lib/preferences.ts`).
- **Reduced motion:** animation is dropped, but AI pacing, run results and scores keep their timing. Subroutine reveals are skipped.

## Decks

Each identity plays its own preconstructed deck (`lib/deck.ts` → `deckForIdentity` in `packages/data/src/decks.ts`; `docs/DECKS.md`), so choosing an identity chooses the deck. The default is the System Gateway starter decks, the ones the sim measures. No deckbuilder (spec §11).

## Not built

- AI in a Web Worker: it runs on the main thread, fast enough not to block.
- A scripted tutorial game (spec §10.4): there's How to play and first-game hints instead. The glossary doesn't link to the Comprehensive Rules.
- IndexedDB image cache and preload toggle (spec §10.2). Images need the CDN; the text fallback always works.
- Action-log export at game over.
- Counters on scored agendas (the score area is a list of names).
- Animated changes to readout stats other than agenda points and click pips.
- A full accessibility pass (spec §10.5): a card menu opened from the keyboard doesn't take focus, and during a card-choice prompt clicking a glowing card chooses it at once.

## Testing

- Unit tests for `lib/` run with `pnpm test`; components have none.
- `pnpm --filter @netrunner/web run e2e`: a Playwright smoke test at a fixed seed (home → run → encounter, History, glossary, card key). Also runs in CI.
- Not regularly exercised: Easy and Hard difficulty.
