#!/usr/bin/env tsx
/**
 * Bot-vs-bot harness (spec §9.5): `pnpm sim --games 500 --seed 1 --corp
 * normal --runner normal`. Reports crash rate, illegal-action rate, average
 * game length in turns, win rate by side, and the distribution of win
 * conditions. Wired into CI as a 200-game smoke run in the PR job once M6
 * lands there (spec §9.5) — not yet added to .github/workflows/ci.yml.
 */
import { ALL_CARDS, asCardCode, type CardCode } from "@netrunner/data";
import { apply, legalActions, newGame, seedRng, type GameState, type Side } from "@netrunner/engine";
import { chooseGameAction } from "./index.js";
import type { Difficulty } from "./types.js";

interface CliOptions {
  games: number;
  seed: number;
  corp: Difficulty;
  runner: Difficulty;
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = { games: 100, seed: 1, corp: "normal", runner: "normal" };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const value = argv[i + 1];
    if (arg === "--games" && value) options.games = Number(value);
    else if (arg === "--seed" && value) options.seed = Number(value);
    else if (arg === "--corp" && value) options.corp = value as Difficulty;
    else if (arg === "--runner" && value) options.runner = value as Difficulty;
  }
  return options;
}

const CORP_IDENTITY = asCardCode("30077");
const RUNNER_IDENTITY = asCardCode("30076");
const CORP_POOL: CardCode[] = ALL_CARDS.filter((c) => c.sideCode === "corp" && c.typeCode !== "identity").map((c) => c.code);
const RUNNER_POOL: CardCode[] = ALL_CARDS.filter((c) => c.sideCode === "runner" && c.typeCode !== "identity").map((c) => c.code);

function buildDeck(pool: readonly CardCode[], size: number): CardCode[] {
  const deck: CardCode[] = [];
  for (let i = 0; i < size; i++) deck.push(pool[i % pool.length]!);
  return deck;
}

type WinCondition = "agenda" | "flatline" | "decked-out" | "unknown";

function classifyWin(state: GameState): WinCondition {
  if (state.winner === "corp") {
    if (state.corp.agendaPoints >= 7) return "agenda";
    return "flatline";
  }
  if (state.winner === "runner") {
    if (state.runner.agendaPoints >= 7) return "agenda";
    return "decked-out";
  }
  return "unknown";
}

interface GameResult {
  crashed: boolean;
  illegalAction: boolean;
  turns: number;
  winner: Side | "draw" | null;
  winCondition: WinCondition | null;
}

const MAX_DECISIONS = 20_000;

function playOneGame(seed: number, corpDifficulty: Difficulty, runnerDifficulty: Difficulty): GameResult {
  let state: GameState;
  try {
    state = newGame({
      seed,
      corp: { identityCode: CORP_IDENTITY, deckCodes: buildDeck(CORP_POOL, 40) },
      runner: { identityCode: RUNNER_IDENTITY, deckCodes: buildDeck(RUNNER_POOL, 40) },
    });
  } catch {
    return { crashed: true, illegalAction: false, turns: 0, winner: null, winCondition: null };
  }

  let corpBotRng = seedRng(seed * 2 + 1);
  let runnerBotRng = seedRng(seed * 2 + 2);

  try {
    for (let i = 0; i < MAX_DECISIONS; i++) {
      if (state.winner !== null) break;

      const decidingSide: Side = state.pendingPrompt ? state.pendingPrompt.player : state.turn.activePlayer;
      const actions = legalActions(state, decidingSide);
      if (actions.length === 0) {
        // No legal actions for the side that needs to act is an engine bug, not a normal state.
        return { crashed: true, illegalAction: false, turns: state.turn.turnNumber, winner: state.winner, winCondition: null };
      }

      const difficulty = decidingSide === "corp" ? corpDifficulty : runnerDifficulty;
      const botRng = decidingSide === "corp" ? corpBotRng : runnerBotRng;
      const choice = chooseGameAction(state, decidingSide, actions, difficulty, botRng);
      if (decidingSide === "corp") corpBotRng = choice.botRng;
      else runnerBotRng = choice.botRng;

      const result = apply(state, choice.action);
      if (result.error) {
        return { crashed: false, illegalAction: true, turns: state.turn.turnNumber, winner: state.winner, winCondition: null };
      }
      state = result.state;
    }
  } catch {
    return { crashed: true, illegalAction: false, turns: state.turn.turnNumber, winner: state.winner, winCondition: null };
  }

  return {
    crashed: false,
    illegalAction: false,
    turns: state.turn.turnNumber,
    winner: state.winner,
    winCondition: state.winner ? classifyWin(state) : null,
  };
}

function main(): void {
  const options = parseArgs(process.argv.slice(2));
  const results: GameResult[] = [];
  for (let i = 0; i < options.games; i++) {
    results.push(playOneGame(options.seed + i, options.corp, options.runner));
  }

  const crashes = results.filter((r) => r.crashed).length;
  const illegal = results.filter((r) => r.illegalAction).length;
  const completed = results.filter((r) => !r.crashed && !r.illegalAction && r.winner !== null);
  const avgTurns = completed.length > 0 ? completed.reduce((sum, r) => sum + r.turns, 0) / completed.length : 0;
  const corpWins = completed.filter((r) => r.winner === "corp").length;
  const runnerWins = completed.filter((r) => r.winner === "runner").length;

  const winConditions: Record<string, number> = {};
  for (const r of completed) {
    const key = r.winCondition ?? "unknown";
    winConditions[key] = (winConditions[key] ?? 0) + 1;
  }

  console.log(`Games: ${options.games} (seed ${options.seed}, corp=${options.corp}, runner=${options.runner})`);
  console.log(`Crashes: ${crashes} (${((crashes / options.games) * 100).toFixed(1)}%)`);
  console.log(`Illegal actions: ${illegal} (${((illegal / options.games) * 100).toFixed(1)}%)`);
  console.log(`Completed: ${completed.length}/${options.games}`);
  console.log(`Average game length: ${avgTurns.toFixed(1)} turns`);
  console.log(
    `Win rate — Corp: ${((corpWins / Math.max(1, completed.length)) * 100).toFixed(1)}%, Runner: ${((runnerWins / Math.max(1, completed.length)) * 100).toFixed(1)}%`
  );
  console.log(`Win conditions: ${JSON.stringify(winConditions)}`);

  if (crashes > 0 || illegal > 0) process.exitCode = 1;
}

main();
