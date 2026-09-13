# Netrunner vs. AI

A single-player Android: Netrunner game against a bot. pnpm monorepo, TypeScript throughout. See README.md for running it.

## Layout

- `packages/data` — card definitions (`getCard(code)`), from NetrunnerDB.
- `packages/engine` — the rules. Pure and immutable: `legalActions(state, side)`, `apply(state, action)` → `{ state, events, error? }`, `view(state, side)` (redacted per player).
  - `src/cards/<code>-<slug>.ts` — one `CardScript` per card; tests in `test/cards/<code>.test.ts`.
  - `src/effects/types.ts` + `resolve.ts` — effects are data. Prefer composing or adding a general effect kind (e.g. `chooseCards`, `choice`) over card-specific engine code.
  - `src/effects/triggers.ts` — triggers; ones that would ask something while a prompt is up wait in `state.pendingTriggers`.
  - `src/phases/` (run, breach), `src/actions/` (legal, apply, install, breaker, explain), `src/state/`.
  - Test helpers: `test/helpers/testGame.ts`, `test/helpers/runScenario.ts`.
- `packages/ai` — bots. `bot.ts` (1-ply `chooseAction`), `eval.ts` (`WEIGHTS`), `policy/corp.ts`, `policy/runner.ts`, `sim.ts`. The AI must read the game only through `view()`, never raw hidden state.
- `apps/web` — Next 15 + Zustand (`lib/store.ts`) + Tailwind + framer-motion. Action/prompt text lives in `lib/labels.ts` (tested in `labels.test.ts`).

## Commands

Run from the repo root. Don't run several pnpm commands in parallel (they race).

- `pnpm test` — all vitest tests. Target while working: `pnpm test packages/engine/test/cards/30039.test.ts`.
- `pnpm typecheck` — engine, tests and web.
- `pnpm run lint`
- `pnpm sim --games 50 --seed 1` — bot vs bot; must report 0 crashes and 0 illegal actions. Use the same seed for before/after comparisons.
- `pnpm --filter @netrunner/web run e2e` — Playwright smoke test (port 4300). Run for UI changes.
- Dev server: the preview launch config `web` (`.claude/launch.json`), not Bash.

## Working on an issue

- One issue per branch and PR; put `Closes #N` in the PR body.
- Read the files the issue names first; don't survey the whole repo.
- Use targeted tests while iterating, then run test, typecheck, lint and sim once before opening the PR.
- Only open the browser for issues that change the UI, and prefer `read_page` over screenshots.
- Keep docs current in the same PR:
  - `docs/CARD_STATUS.md` — how each card is scripted and what's simplified
  - `docs/RULES_QUESTIONS.md` — rules simplifications and their status
  - `docs/UI_STATUS.md` — UI behavior
  - `docs/AI_STATUS.md` — bot behavior, with sim numbers
- Commits use this repo's configured identity (`ben@husky-lab.com`); don't change git config.
