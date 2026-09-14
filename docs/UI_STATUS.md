# UI status

`apps/web` is Next.js 15 (App Router, static export) + React 19 + Zustand + Tailwind + framer-motion. No game logic lives in React: every state change goes through `@netrunner/engine` (`legalActions`, `apply`, `view`) and every AI move through `@netrunner/ai`. `lib/store.ts` holds the `GameState` and drives both.

This describes the app as it is now. How it got here is in PR descriptions and git history.

## Screens

- **Home** (`HomeScreen`): side, AI difficulty, each side's identity (with its ability and the deck it plays), optional seed, and the unofficial-fan-project notice.
- **Table** (`app/page.tsx`): one full-window table modeled on MTG Arena, with no side panels and no scrolling. Your side is always at the bottom; the table mirrors when you play Corp.
- **Game over** (`GameOverScreen`): comes up once the last run's result has played. Shows how the game was won (with the winner's real agenda total) and the score, with Rematch (same side, difficulty, seed and identities), Review the table (no Rewind from there), New game, and both identities by name over a copyable seed/side/difficulty string with identity codes. From then on every hidden card is shown (`lib/reveal.ts`): the opponent's hand and face-down installs. R&D and the Stack stay face down.

## The table

- **Top band:** the opponent's readout, their hand peeking in face down (`HandPeek`), and two round buttons (`TableMenu`): History, which opens the log, and the ⚙ menu (Rewind to start of your turn, Quit). Rewind asks first, in a dialog that says cards you've seen since then stay known to you; Escape cancels. It goes back to the start of your latest turn, even during the AI's turn, and the AI replays the same way from there. Before your first turn it restarts the game. Once the game is over the menu has no Rewind. Nothing limits how often you rewind or stops a rewind after you've seen hidden cards.
- **Corp half** (`ServerRow` → `ServerTile`): each server is a column: remotes, then HQ, R&D, Archives. Root cards and the central piles sit at the Corp's edge, ice lies sideways stacking toward the Runner, and a Run button sits at the Runner's end.
- **Runner half** (`RigArea`): programs, hardware and resources as labeled groups on one row.
- **Bottom band:** your readout, your hand fanned along the edge (`HandFan`), and piles (`Piles`) and turn controls (`TurnControls`) at bottom right.
- **Sizing** (`lib/tableLayout.ts`): each half picks the largest card width at which its contents fit, so it shrinks as it fills. Hand, readouts and zoom scale from the window through CSS variables, and the top and bottom bands are as tall as the readouts need. On windows under 941px tall the opponent's readout is smaller than yours (80% at 720px), to leave the halves more room.
- **Readouts** (`PlayerAvatar`): a portrait with the credit pool in a big badge, the identity's name, and labeled stat tiles: Clicks (with pips), Agenda, MU and Tags for the Runner, plus Link above 0; Clicks, Agenda and Bad Pub for the Corp, plus Tags above 0. Tiles at 0 are dimmed; Runner tags and bad publicity above 0 turn red with a ring and a ⚠. Scored agendas are listed by name on one line; past three, the rest collapse into a "+N" chip that lists them on hover. During an Overclock run, a "+5c this run" pill.
- **Cards** (`CardView`): NetrunnerDB images (lazy, no referrer), a text card from `CardDef` if the image fails, a card back when the card is hidden from you. Tokens (advancement, agenda, power, virus, credit) are pills with glyphs, also on face-down cards. A badge links hosted cards ("+ Botulus" on the ice, "on Diviner" on the program). Hover or focus shows a card large (`HoverZoom`).

## Acting

- **Cards:** clicking a card opens `ActionMenu` with exactly its legal actions; cards with a legal action glow. The menu runs from near the top of the window down to just above where a raised hand card reaches, and nothing in it scrolls: the card image scales to the height left above the actions, and the card's text is the text printed on it (a text card if the image fails). One action is a big yellow button. An install with three or more places (ice from HQ, a Trojan with several ice to go on) is a big "Install ▴" button whose list of places ("HQ · free") opens just above it over the dimmed card, clear of the hand and the table; picking one installs, and Escape or an outside click closes it. Any other set of actions is a column of equal, smaller yellow buttons with a short title and a detail line ("Advance", "Use"). The full wording is always the accessible name. For 0.4s after the menu opens, its action buttons and install places ignore mouse clicks and taps, and so does the second click of a slower double-click, so double-clicking a card can't take an action that opened under the pointer. Close, Install ▴, and Enter or Space work at once. Hovering an install onto another card marks that card. Button text, including costs, comes from `lib/labels.ts`.
- **Basic actions:** labeled buttons in `TurnControls`, plus shortcuts: click your credit badge to gain a credit, or the Stack (R&D as Corp) to draw. An empty pile isn't a shortcut; the Draw button stays (the rules allow it) and its detail line says the pile is empty, or for the Corp that drawing loses. End Turn spends leftover clicks on credits and needs a second click. As Corp, if an agenda can be scored after your last click, the turn waits under "Score an agenda or end your turn": score it from the table, or press End turn (one click, since no clicks are left).
- **Discard piles** (`DiscardPileButton` → `PileViewer`): the Heap and Archives show their newest face-up card and are buttons ("View your Heap, 12 cards") that open a full-screen grid of the whole pile, newest first, with hover zoom. Archives' face-down cards are a separate group: readable for the Corp, card backs for the Runner. Close, Escape or a click on the backdrop closes it, and focus stays inside while it's open. A pile a prompt is choosing from doesn't open (the prompt shows those cards), and a new prompt closes the viewer.
- **Prompts** (`PromptBar`): a bottom bar headed with the prompt's text. For card choices, choosable cards on the table or in the hand glow and can be clicked. Face-up choices from anywhere else (an icebreaker in the stack, a card in Archives) are drawn as cards in the bar, which enlarge on hover and are clicked to choose. More than 8 choices that aren't on the table open `CardPicker`, a full-screen grid. A trash decision on access gets a centered `AccessPanel` with the trash cost against your credits. While any prompt of yours is up, a run result still on screen (`RunResult`) moves to a compact column at the left edge, so the card you accessed last stays readable without covering the decision or the cards it asks you to click.
- **Runs** (`EncounterStage` → `EncounterView`): a center stage over the left of the opponent's half shows the phase and the current ice with its subroutines (broken or not, by icon and text). "Break or weaken this ice" lists each usable card with its strength, boost and break buttons (one button per choice of subroutines when it can't break them all), and why it can't act; a card for another kind of ice takes one line. The ice card is sized to fit the stage at rest, and when the list beside it needs more room the stage grows down over the midline and the left of your own half (covering your cards there), stopping above your readout and hand (`stageMaxHeight` in `lib/tableLayout.ts`). Past that, the list scrolls beside the ice. A footer row at the bottom of the stage holds the run's controls: Continue, Do not rez or Let them in as the big button, Jack out beside it. It never shrinks. The Corp's rez choices are buttons with costs at the top of the stage, and "Let them in" closes the approach-server window. `RunPathOverlay` draws the run path, and other servers dim.
- **Lethal-run warning:** once per game, before a run into known damage larger than the grip (the AI's `knownLethalDamage`); it never blocks.

## Feedback

- **AI turn:** revealed one action at a time with a highlight on the card it touched and a Skip control. Cards it plays, installs face up, rezzes or scores show large mid-table (`AiReveal`, hidden during runs). `Toasts` report opponent actions and AI choices.
- **Subroutines** reveal one at a time (`continueEncounter`/`skipSubroutineReveal` in the store); the engine still resolves them in one `apply`.
- **Run results** (`RunResult`, `lib/runBeats.ts`): accessed cards fly out, get stamped (stolen, trashed, stays), and move to where they end up, then a banner says successful, failed (and which ice ended it) or jacked out. Cards from the human's own run stay until clicked, dismissed (button or Escape) or the human acts again; the AI's accessed cards and every banner time out, the AI's cards pausing while the pointer moves onto them, for at most 5 seconds in all (a card appearing under a resting pointer doesn't pause). AI playback waits for these.
- **Log:** `HistoryDrawer` lists events newest first, one sentence each (`describeEvent` in `lib/labels.ts`), leaving out bookkeeping and zero amounts. Card names come from your view as it is now: a card you can't see reads "a card", and one that becomes visible later is named on older lines too, except draws and cards put into HQ or R&D. Lines aren't grouped by turn or run.
- **Reduced motion:** animation is dropped and AI-turn pacing is skipped; run results keep their timing, since they carry information.

## Decks

Each identity plays its own preconstructed deck (`lib/deck.ts` → `deckForIdentity` in `packages/data/src/decks.ts`; `docs/DECKS.md`), so choosing an identity chooses the deck, and the home screen names it under the identity. The default is the System Gateway starter decks, The Catalyst vs The Syndicate. The sim defaults to the same decks, so a human plays the decks the bots are measured with. A deckbuilder is v1 stretch scope (spec §11).

## Not built

- AI in a Web Worker: it runs on the main thread, and decisions are fast enough not to block.
- Tutorial mode and the rules reference drawer (spec §10.4).
- IndexedDB image cache and preload toggle (spec §10.2). Images need the CDN; the text fallback always works.
- Action-log export at game over.
- Counters on scored agendas (the score area is a list of names).
- Animated stat changes on the readouts.
- A full accessibility walk-through (spec §10.5). Focus rings and non-color state are in place.

## Testing

- Unit tests for `lib/` (labels, actionMatch, piles, runBeats, store, tableLayout, tokens) run with `pnpm test`.
- `pnpm --filter @netrunner/web run e2e`: a Playwright smoke test at a fixed seed (home → run → ice encounter → resolve, and the History drawer). Also runs in CI.
- Not regularly exercised: Easy and Hard difficulty.
