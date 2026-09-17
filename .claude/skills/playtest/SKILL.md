---
name: playtest
description: Drive and inspect a live game in the web dev build for QA or to verify a UI change — reaching the store and engine from the page, building rare board states, browser-tool gotchas, and filing findings as GitHub issues. Use when playtesting, soak-testing, or checking UI behaviour in the browser.
---

# Playtesting the web app

Start the dev server with the preview launch config `web` (`.claude/launch.json`), not Bash.

## Reaching game state

- The store isn't on `window`. For inspection, get webpack's require from the dev bundle: `webpackChunk_N_E.push([[Symbol()], {}, r => req = r])`, then scan `req.c` for module exports: `useGameStore` (lib/store.ts), `legalActions` + `view` + `apply` (engine), `getCard` + `ALL_CARDS` (data), `describeAction` + `describeEvent` (labels), `defaultGameSetup` (lib/deck.ts).
- `newGame(defaultGameSetup(seed))` is pure, so you can search seeds for an opening hand with the cards you want.
- Rare states (tags, bad publicity, several scored agendas, a card in grip): `structuredClone` the store's `gameState`, edit it, then `useGameStore.setState({ gameState })`.
  - Scored agendas need `zone: { kind: "corp-score" }` (or `"runner-score"`) and their id in that side's `scoreArea`.
  - To put a card in hand, change a grip instance's `code`.
  - Ice: `zone: { kind: "server-ice", serverId }` and push the id to `servers[id].ice`, innermost first. Install breakers through `legalActions` + `requestAction`, with extra credits.
- Playing the other seat mid-run: `setState({ humanSide: "corp", gameState })` works when the next decision is the new human side's. If the AI must act next, nothing starts it; `apply` that step yourself and set the resulting `gameState` too.
- `getCard(code)` throws on unknown codes; wrap scans over code ranges in try/catch.
- A game that ends mid-breach (flatline on access) leaves `run.phase === "success"`, so wait on `winner`, not `!run`.
- Editing a module the store imports (lib/store.ts, lib/runCamera.ts) resets the game on HMR; component-only edits keep it.

## Browser-tool gotchas

- Prefer DOM and state reads to screenshots: screenshots can lag a frame or render oddly scaled. `zoom` doesn't crop; to see a small region, temporarily set `main.style.transform = "scale(3)"` with a matching `transformOrigin`, wait ~1s, screenshot, then clear both.
- After `navigate` or `resize_window`, wait 1–2s before measuring: table sizes come from a ResizeObserver re-render.
- While the Browser pane is hidden, `read_page`/`find` return an empty page and ResizeObserver doesn't fire (so `useElementSize` sizes go stale). `get_page_text` and `javascript_tool` still work: click with `button.click()` and read `aria-label || textContent`.
- Click by `ref`, not coordinates. Hand cards overlap, so re-`find` after the hand changes.
- End Turn needs its confirming second click within a few seconds: send both clicks in one `browser_batch`.
- Uppercase-styled labels come back uppercase from `innerText`; match case-insensitively or use `textContent`.
- The tool can't type `?` (it arrives with `key === ""`). Dispatch `new KeyboardEvent("keydown", { key: "?", bubbles: true, cancelable: true })`. K and Tab work.
- Synthetic hover: React ignores a lone `pointerover`. Send `pointerout` on the element being left (relatedTarget = new target), then `pointerover` on the new one.
- `javascript_tool` times out at 45s and a `browser_batch` after about 200s. For long waits, batch several `await new Promise(r => setTimeout(r, 40000))` calls and read state in the last.
- Park the pointer in a corner before AI turns: hovering the AI's accessed card pauses its playback.

## Runs and timing

- Your own run's access results wait for a card click, Dismiss, Escape or your next action; dismiss them or the AI's turn won't continue. The AI's time out but pause while hovered.
- Run scene hooks: `section[aria-label^="Run on"]`. Gates are `ol[aria-label^="Ice protecting"] > li`, whose inline style holds the camera pose. Gates take about a second to move and Continue plays a subroutine reveal first, so wait ~2s before reading the camera.

## Soak testing

Run a page-side loop on `window` (deadline, per-game records, invariant, no-op and stall checks, full event logs for games that end by turn 4) and poll it from tool calls. A random human Corp loses in 2–4 turns by installing agendas unprotected; confirm fast wins by summing stolen agendas' points against the score.

## Environment

- A fresh worktree may lack `node_modules/@netrunner/*` links ("Failed to load url @netrunner/data", "Cannot find module '@netrunner/engine'"). Run `pnpm install --frozen-lockfile`, adding `--force` if it says up to date but links are still missing.
- In zsh, `for c in "pnpm test" ...; do $c; done` fails (no word splitting); use `eval "$c"`.

## Filing findings

File each confirmed bug as a GitHub issue straight away (`gh issue create`); no need to ask first. Check open issues for duplicates. Make each issue self-contained: seed or steps, expected vs actual, and files if known. Collect small UX points in one polish-list issue rather than many.
