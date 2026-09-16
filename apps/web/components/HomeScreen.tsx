"use client";

import type { Difficulty } from "@netrunner/ai";
import { deckForIdentity, getCard, type CardCode } from "@netrunner/data";
import type { Side } from "@netrunner/engine";
import { useEffect, useState } from "react";
import { CORP_IDENTITIES, RUNNER_IDENTITIES, type IdentityChoice } from "../lib/deck";
import { invalidSeedLabel } from "../lib/labels";
import { clearSavedGame, loadGameSetup, loadSavedGame, type SavedGame } from "../lib/savedGame";
import { MAX_SEED, parseSeed } from "../lib/seed";
import { useGameStore } from "../lib/store";
import { CardText } from "./CardText";

/** One side's identity: a dropdown of every identity for that side, with the chosen one's ability and the deck it plays underneath. */
function IdentityPicker({
  side,
  value,
  options,
  onChange,
}: {
  side: Side;
  value: CardCode;
  options: readonly CardCode[];
  onChange: (code: CardCode) => void;
}) {
  const def = getCard(value);
  return (
    <label className="flex flex-1 flex-col gap-1">
      <span className="text-xs font-semibold uppercase tracking-wide text-[#9aa3b8]">{side === "corp" ? "Corp identity" : "Runner identity"}</span>
      <select
        className="focus-ring rounded border border-line bg-panel px-3 py-2 text-sm"
        value={value}
        onChange={(e) => onChange(e.target.value as CardCode)}
      >
        {options.map((code) => (
          <option key={code} value={code}>
            {getCard(code).title}
          </option>
        ))}
      </select>
      <CardText text={def.text?.trim() ? def.text : "No ability."} className="text-[11px] leading-snug text-[#9aa3b8]" />
      <span className="text-[11px] text-[#9aa3b8]">Deck: {deckForIdentity(value).name}</span>
    </label>
  );
}

const titleCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "Runner vs Normal Corp · turn 4 · seed 4004" — enough to tell which game a save is. */
function savedGameSummary(saved: SavedGame): string {
  const opponent = saved.humanSide === "corp" ? "Runner" : "Corp";
  return `${titleCase(saved.humanSide)} vs ${titleCase(saved.difficulty)} ${opponent} · turn ${saved.turnNumber} · seed ${saved.seed}`;
}

/**
 * Home screen (spec §10.4): choose side, opponent difficulty, both sides'
 * identities, and an optional seed. Each identity plays its own
 * preconstructed deck (spec §8, lib/deck.ts), so there's no separate deck
 * choice; a real deckbuilder is explicit v1 stretch scope (spec §11). Starts
 * from the last game's side, difficulty and identities, and offers to resume
 * a game left unfinished by a reload or a closed tab (lib/savedGame.ts).
 */
export function HomeScreen() {
  const [side, setSide] = useState<Side>("runner");
  const [difficulty, setDifficulty] = useState<Difficulty>("normal");
  const [seedText, setSeedText] = useState("");
  const [identities, setIdentities] = useState<IdentityChoice>(() => useGameStore.getState().identities);
  const [saved, setSaved] = useState<SavedGame | null>(null);
  const startGame = useGameStore((s) => s.startGame);
  const resumeGame = useGameStore((s) => s.resumeGame);

  // Read from this browser's storage once mounted, not while rendering, so the prerendered page matches the first render.
  useEffect(() => {
    const setup = loadGameSetup();
    setSide(setup.side);
    setDifficulty(setup.difficulty);
    setIdentities(setup.identities);
    setSaved(loadSavedGame());
  }, []);

  const seedInput = parseSeed(seedText);
  const seedError = seedInput.kind === "invalid" ? invalidSeedLabel(MAX_SEED, seedInput.reproSeed) : null;

  function handleStart() {
    if (seedInput.kind === "invalid") return;
    const seed = seedInput.kind === "seed" ? seedInput.seed : Math.floor(Math.random() * 1_000_000);
    startGame(side, difficulty, seed, identities);
  }

  function handleResume() {
    if (saved && !resumeGame(saved)) setSaved(null);
  }

  function handleDiscardSave() {
    clearSavedGame();
    setSaved(null);
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-6 p-8">
      <div>
        <h1 className="text-2xl font-bold text-accent">Netrunner vs. AI</h1>
        <p className="mt-1 text-sm text-[#9aa3b8]">
          Single-player Android: Netrunner (System Gateway) against a local, deterministic heuristic bot. No server, no
          account — everything runs in your browser.
        </p>
      </div>

      {saved && (
        <section aria-label="Game in progress" className="flex items-center gap-3 rounded border border-accent/60 bg-accent/5 p-3">
          <p className="flex-1 text-sm">
            <span className="font-semibold">Game in progress</span>
            <span className="block text-xs text-[#9aa3b8]">{savedGameSummary(saved)}</span>
          </p>
          <button type="button" className="focus-ring rounded border border-line px-3 py-2 text-sm hover:border-accent" onClick={handleDiscardSave}>
            Discard
          </button>
          <button type="button" className="focus-ring rounded bg-accent px-4 py-2 text-sm font-semibold text-ink hover:brightness-110" onClick={handleResume}>
            Resume game
          </button>
        </section>
      )}

      <fieldset className="flex flex-col gap-2">
        <legend className="text-xs font-semibold uppercase tracking-wide text-[#9aa3b8]">Play as</legend>
        <div className="flex gap-2">
          {(["corp", "runner"] as const).map((s) => (
            <button
              key={s}
              type="button"
              className={`focus-ring flex-1 rounded border px-3 py-2 text-sm capitalize ${side === s ? "border-accent bg-accent/10 text-accent" : "border-line"}`}
              onClick={() => setSide(s)}
              aria-pressed={side === s}
            >
              {s}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="text-xs font-semibold uppercase tracking-wide text-[#9aa3b8]">Opponent difficulty</legend>
        <div className="flex gap-2">
          {(["easy", "normal", "hard"] as const).map((d) => (
            <button
              key={d}
              type="button"
              className={`focus-ring flex-1 rounded border px-3 py-2 text-sm capitalize ${difficulty === d ? "border-accent bg-accent/10 text-accent" : "border-line"}`}
              onClick={() => setDifficulty(d)}
              aria-pressed={difficulty === d}
            >
              {d}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-col gap-4 sm:flex-row">
        <IdentityPicker side="corp" value={identities.corp} options={CORP_IDENTITIES} onChange={(corp) => setIdentities((i) => ({ ...i, corp }))} />
        <IdentityPicker
          side="runner"
          value={identities.runner}
          options={RUNNER_IDENTITIES}
          onChange={(runner) => setIdentities((i) => ({ ...i, runner }))}
        />
      </div>

      <label className="flex flex-col gap-1">
        <span className="text-xs font-semibold uppercase tracking-wide text-[#9aa3b8]">Seed (optional)</span>
        <input
          type="text"
          inputMode="numeric"
          className={`focus-ring rounded border bg-panel px-3 py-2 text-sm ${seedError ? "border-red-400" : "border-line"}`}
          placeholder="random"
          value={seedText}
          onChange={(e) => setSeedText(e.target.value)}
          aria-invalid={seedError !== null}
          aria-describedby={seedError ? "seed-error" : undefined}
        />
        {seedError && (
          <span id="seed-error" className="text-xs text-red-400">
            {seedError}
          </span>
        )}
      </label>

      <button
        type="button"
        className="focus-ring rounded bg-accent px-4 py-3 font-semibold text-ink hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:brightness-100"
        onClick={handleStart}
        disabled={seedError !== null}
      >
        New game
      </button>

      <footer className="mt-4 text-[11px] leading-relaxed text-[#6b7284]">
        Unofficial fan project. Android: Netrunner is © Fantasy Flight Games / Wizards of the Coast. Netrunner is
        currently developed by Null Signal Games. This project is not associated with, produced by, or endorsed by
        either. System Gateway is a free print-and-play product —{" "}
        <a href="https://nullsignal.games" className="underline hover:text-accent" target="_blank" rel="noreferrer">
          consider supporting Null Signal Games
        </a>
        .
      </footer>
    </main>
  );
}
