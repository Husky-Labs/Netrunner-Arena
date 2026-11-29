# Netrunner vs. AI

A single-player Android: Netrunner game against a bot. pnpm monorepo, TypeScript throughout. See README.md for running it.

## Layout

- `packages/data` — card definitions (`getCard(code)`), from NetrunnerDB.
- `packages/engine` — the rules. Pure and immutable: `legalActions(state, side)`, `apply(state, action)` → `{ state, events, error? }`, `view(state, side)` (redacted per player).
  - `src/cards/<code>-<slug>.ts` — one `CardScript` per card; tests in `test/cards/<code>.test.ts`.
  - `src/effects/types.ts` — effects are data. `resolve.ts` dispatches each kind to its area's module (`economy`, `damage`, `cardActions`, `runnerInstalls`, `runs`). Prefer composing or adding a general effect kind, condition or `CardScript` hook (e.g. `chooseCards`, `choice` with `availableWhen`, `accessBonus`) over card-specific engine code.
  - `src/actions/events.ts` — every `GameEvent` kind; `src/state/prompt.ts` — every prompt kind.
  - `src/effects/triggers.ts` — triggers; ones that would ask something while a prompt is up wait in `state.pendingTriggers`.
  - `src/actions/costs.ts` — every Runner credit payment goes through `payRunnerCredits`, which spends a run's own credits (Overclock's) before the pool.
  - `src/phases/` (run, breach), `src/actions/` (legal, apply, install, breaker, explain), `src/state/`.
  - Test helpers: `test/helpers/testGame.ts`, `test/helpers/runScenario.ts`.
- `packages/ai` — bots. `bot.ts` (1-ply `chooseAction`), `eval.ts` (`WEIGHTS`), `policy/corp.ts`, `policy/runner.ts`, `sim.ts`. The AI must read the game only through `view()`, never raw hidden state.
- `apps/web` — Next 15 + Zustand + Tailwind + framer-motion. `lib/store.ts` holds the store's actions (shape in `storeTypes.ts`); `lib/playback.ts` owns every timer and what waits for what on screen. Action and prompt text lives in `lib/labels.ts`, and log, recap and game-over text in `lib/eventText.ts` (each tested beside it).

## Commands

Run from the repo root. Don't run several pnpm commands in parallel (they race).

- `pnpm test` — all vitest tests. Target while working: `pnpm test packages/engine/test/cards/30039.test.ts`.
- `pnpm typecheck` — engine, tests and web.
- `pnpm format` — Prettier; CI runs `pnpm format:check`. Format before committing.
- `pnpm run lint` — also blocks importing another package's files (use its entry point) and non-exhaustive `switch`es over unions.
- `pnpm knip` — unused files, exports and dependencies; delete or un-export what it flags.
- `pnpm sim:check` — 200 bot-vs-bot games on seed 1, as CI runs; must report 0 crashes, illegal actions and stalls. It prints the seed of any failing game. Compare AI changes against the baseline in `docs/AI_STATUS.md`; `pnpm sim --games N --seed S` for other runs.
- `pnpm --filter @netrunner/web run e2e` — Playwright smoke test (port 4300). Run for UI changes.
- Dev server: the preview launch config `web` (`.claude/launch.json`), not Bash.

## Working on an issue

- First, rename the session to the issue's title, not its number: call `mcp__ccd_session_mgmt__set_session_title` with `session_id: "self"` and e.g. "Zoom the table into the attacked server", not "#116". The app titles sessions from your first message, so without this call the number sticks.
- Approvals, merging, QA and reporting follow @~/Projects/Husky Lab/coordination.md, which wins where this file disagrees. Workers report to the Netrunner coordinator session, not to Ben.
- One issue per branch and PR: cut `claude/<N>-<slug>` from the latest `origin/main` in its own worktree, and open a draft PR with `Closes #N` and an `Auto-merge class:` line (or say it needs Ben's verdict).
- `main` deploys to production on Vercel; every PR gets a preview. Once QA passes on the preview, comment on the issue: the preview URL first, then a "What to try" checklist, the QA summary and screenshots.
- Every GitHub comment starts with `🤖 Claude · #N <short name>` (workers) or `🤖 Claude · coordinator`. The repo is public: be factual and modest, and never write in Ben's voice.
- Read the files the issue names first; don't survey the whole repo.
- Use targeted tests while iterating, then run test, typecheck, lint, knip and `sim:check` once before opening the PR.
- Only open the browser for issues that change the UI, and prefer `read_page` over screenshots. The `playtest` skill has the techniques for inspecting a live game.
- Docs describe the current state, not history. Only edit one when something it says becomes false, or when you add a simplification or limitation. The story of a change goes in the PR description. Name the behaviour and the file that owns it, not exact sizes, delays or other constants (those live in code and tests). Keep them short:
  - `docs/CARD_STATUS.md` — one row per card: what's simplified or non-obvious
  - `docs/RULES_QUESTIONS.md` — where the engine differs from the rules; delete an entry once it's fixed
  - `docs/UI_STATUS.md` — what the app does now and what isn't built
  - `docs/AI_STATUS.md` — how the bots play, the sim baseline, and experiments already measured
- `Spec/NETRUNNER_SPEC.md` is the original design, for reference only (code comments cite "spec §N"); its §16 lists where the build differs. Don't read it whole.
- Commits use this repo's configured identity (`ben@husky-lab.com`); don't change git config.
