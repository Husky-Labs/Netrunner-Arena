"use client";

import type { Difficulty } from "@netrunner/ai";
import type { Side } from "@netrunner/engine";
import { useState } from "react";
import { useGameStore } from "../lib/store";

/**
 * Home screen (spec §10.4): choose side, opponent difficulty, and an
 * optional seed. Deck choice is not offered — v1 uses a single default
 * deck per side (see lib/deck.ts); a real deckbuilder is explicit v1
 * stretch scope (spec §11).
 */
export function HomeScreen() {
  const [side, setSide] = useState<Side>("runner");
  const [difficulty, setDifficulty] = useState<Difficulty>("normal");
  const [seedText, setSeedText] = useState("");
  const startGame = useGameStore((s) => s.startGame);

  function handleStart() {
    const seed = seedText.trim() ? Number(seedText) : Math.floor(Math.random() * 1_000_000);
    startGame(side, difficulty, Number.isFinite(seed) ? seed : 1);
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

      <label className="flex flex-col gap-1">
        <span className="text-xs font-semibold uppercase tracking-wide text-[#9aa3b8]">Seed (optional)</span>
        <input
          type="text"
          inputMode="numeric"
          className="focus-ring rounded border border-line bg-panel px-3 py-2 text-sm"
          placeholder="random"
          value={seedText}
          onChange={(e) => setSeedText(e.target.value)}
        />
      </label>

      <button type="button" className="focus-ring rounded bg-accent px-4 py-3 font-semibold text-ink hover:brightness-110" onClick={handleStart}>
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
