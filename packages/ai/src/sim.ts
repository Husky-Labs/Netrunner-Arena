#!/usr/bin/env tsx
/**
 * Bot-vs-bot harness (spec §9.5): `pnpm sim --games 500 --seed 1 --corp
 * normal --runner normal`. Reports crash rate, illegal-action rate, average
 * game length in turns, win rate by side, and the distribution of win
 * conditions. CI runs it as a 200-game smoke run.
 *
 * Decks come from packages/data/src/decks.ts, the ones a human plays. The
 * default is the app's default game, the System Gateway starter decks.
 * `--corp-deck <id>` / `--runner-deck <id>` pick others; `standard` cycles
 * through that side's standard decks (game i plays deck i mod n, so both
 * set to `standard` covers all 12 pairings every 12 games).
 */
import { STANDARD_DECKS, deckCodes, getDeck, type DeckDef } from "@netrunner/data";
import { AGENDA_POINTS_TO_WIN, apply, decidingSide, legalActions, newGame, seedRng, type GameState, type Side } from "@netrunner/engine";
import { chooseGameAction } from "./index.js";
import type { Difficulty } from "./types.js";

interface CliOptions {
  games: number;
  seed: number;
  corp: Difficulty;
  runner: Difficulty;
  corpDeck: string;
  runnerDeck: string;
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = { games: 100, seed: 1, corp: "normal", runner: "normal", corpDeck: "tutorial-syndicate", runnerDeck: "tutorial-catalyst" };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const value = argv[i + 1];
    if (arg === "--games" && value) options.games = Number(value);
    else if (arg === "--seed" && value) options.seed = Number(value);
    else if (arg === "--corp" && value) options.corp = value as Difficulty;
    else if (arg === "--runner" && value) options.runner = value as Difficulty;
    else if (arg === "--corp-deck" && value) options.corpDeck = value;
    else if (arg === "--runner-deck" && value) options.runnerDeck = value;
  }
  return options;
}

/** The decks a `--corp-deck`/`--runner-deck` value names, in the order games cycle through them. */
function decksFor(choice: string, side: Side): readonly DeckDef[] {
  if (choice === "standard") return STANDARD_DECKS.filter((d) => d.side === side);
  const deck = getDeck(choice);
  if (deck.side !== side) throw new Error(`${choice} is a ${deck.side} deck, not a ${side} deck`);
  return [deck];
}

type WinCondition = "agenda" | "flatline" | "decked-out" | "unknown";

function classifyWin(state: GameState): WinCondition {
  if (state.winner === "corp") {
    if (state.corp.agendaPoints >= AGENDA_POINTS_TO_WIN) return "agenda";
    return "flatline";
  }
  if (state.winner === "runner") {
    if (state.runner.agendaPoints >= AGENDA_POINTS_TO_WIN) return "agenda";
    return "decked-out";
  }
  return "unknown";
}

interface GameResult {
  crashed: boolean;
  illegalAction: boolean;
  /** Hit `MAX_DECISIONS` with no winner — a loop the bots can't get out of. */
  stalled: boolean;
  /** What went wrong, for a crash, illegal action or stall — printed with the game's seed so it can be replayed. */
  problem?: string;
  turns: number;
  winner: Side | "draw" | null;
  winCondition: WinCondition | null;
}

const MAX_DECISIONS = 20_000;

function describeError(error: unknown): string {
  return error instanceof Error ? (error.stack ?? error.message) : String(error);
}

function playOneGame(seed: number, corpDeck: DeckDef, runnerDeck: DeckDef, corpDifficulty: Difficulty, runnerDifficulty: Difficulty): GameResult {
  let state: GameState;
  try {
    state = newGame({
      seed,
      corp: { identityCode: corpDeck.identity, deckCodes: deckCodes(corpDeck) },
      runner: { identityCode: runnerDeck.identity, deckCodes: deckCodes(runnerDeck) },
    });
  } catch (error) {
    return { crashed: true, illegalAction: false, stalled: false, problem: describeError(error), turns: 0, winner: null, winCondition: null };
  }

  let corpBotRng = seedRng(seed * 2 + 1);
  let runnerBotRng = seedRng(seed * 2 + 2);

  try {
    for (let i = 0; i < MAX_DECISIONS; i++) {
      if (state.winner !== null) break;

      const side: Side = decidingSide(state);
      const actions = legalActions(state, side);
      if (actions.length === 0) {
        // No legal actions for the side that needs to act is an engine bug, not a normal state.
        const problem = `no legal actions for the ${side} (phase ${state.turn.phase})`;
        return { crashed: true, illegalAction: false, stalled: false, problem, turns: state.turn.turnNumber, winner: state.winner, winCondition: null };
      }

      const difficulty = side === "corp" ? corpDifficulty : runnerDifficulty;
      const botRng = side === "corp" ? corpBotRng : runnerBotRng;
      const choice = chooseGameAction(state, side, actions, difficulty, botRng);
      if (side === "corp") corpBotRng = choice.botRng;
      else runnerBotRng = choice.botRng;

      const result = apply(state, choice.action);
      if (result.error) {
        const problem = `${result.error.message}: ${JSON.stringify(choice.action)}`;
        return { crashed: false, illegalAction: true, stalled: false, problem, turns: state.turn.turnNumber, winner: state.winner, winCondition: null };
      }
      state = result.state;
    }
  } catch (error) {
    return {
      crashed: true,
      illegalAction: false,
      stalled: false,
      problem: describeError(error),
      turns: state.turn.turnNumber,
      winner: state.winner,
      winCondition: null,
    };
  }

  const stalled = state.winner === null;
  return {
    crashed: false,
    illegalAction: false,
    stalled,
    ...(stalled ? { problem: `no winner after ${MAX_DECISIONS} decisions` } : {}),
    turns: state.turn.turnNumber,
    winner: state.winner,
    winCondition: state.winner ? classifyWin(state) : null,
  };
}

function main(): void {
  const options = parseArgs(process.argv.slice(2));
  const corpDecks = decksFor(options.corpDeck, "corp");
  const runnerDecks = decksFor(options.runnerDeck, "runner");
  const results: GameResult[] = [];
  for (let i = 0; i < options.games; i++) {
    const seed = options.seed + i;
    const corpDeck = corpDecks[i % corpDecks.length]!;
    const runnerDeck = runnerDecks[i % runnerDecks.length]!;
    const result = playOneGame(seed, corpDeck, runnerDeck, options.corp, options.runner);
    if (result.problem) console.error(`Game seed ${seed} (${corpDeck.id} vs ${runnerDeck.id}): ${result.problem}`);
    results.push(result);
  }

  const crashes = results.filter((r) => r.crashed).length;
  const illegal = results.filter((r) => r.illegalAction).length;
  const stalled = results.filter((r) => r.stalled).length;
  const completed = results.filter((r) => !r.crashed && !r.illegalAction && r.winner !== null);
  const avgTurns = completed.length > 0 ? completed.reduce((sum, r) => sum + r.turns, 0) / completed.length : 0;
  const corpWins = completed.filter((r) => r.winner === "corp").length;
  const runnerWins = completed.filter((r) => r.winner === "runner").length;

  const winConditions: Record<string, number> = {};
  for (const r of completed) {
    const key = r.winCondition ?? "unknown";
    winConditions[key] = (winConditions[key] ?? 0) + 1;
  }

  console.log(
    `Games: ${options.games} (seed ${options.seed}, corp=${options.corp}, runner=${options.runner}, corp-deck=${options.corpDeck}, runner-deck=${options.runnerDeck})`
  );
  console.log(`Crashes: ${crashes} (${((crashes / options.games) * 100).toFixed(1)}%)`);
  console.log(`Illegal actions: ${illegal} (${((illegal / options.games) * 100).toFixed(1)}%)`);
  console.log(`Stalled: ${stalled}`);
  console.log(`Completed: ${completed.length}/${options.games}`);
  console.log(`Average game length: ${avgTurns.toFixed(1)} turns`);
  console.log(
    `Win rate — Corp: ${((corpWins / Math.max(1, completed.length)) * 100).toFixed(1)}%, Runner: ${((runnerWins / Math.max(1, completed.length)) * 100).toFixed(1)}%`
  );
  console.log(`Win conditions: ${JSON.stringify(winConditions)}`);

  if (crashes > 0 || illegal > 0 || stalled > 0) process.exitCode = 1;
}

main();
