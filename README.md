# Netrunner vs. AI

A single-player Android: Netrunner (System Gateway) game in the browser, against a heuristic AI.
See [ABOUT.md](ABOUT.md) for attribution.

## Run the game locally

You need **Node 20 or newer** and **pnpm 9** (`corepack enable` gives you the pinned pnpm, or
`npm install -g pnpm@9`).

```bash
pnpm install
```

```bash
pnpm --filter @netrunner/web dev
```

Then open <http://localhost:3000>. If port 3000 is taken, Next prints the port it picked instead.

On the home screen, pick a side (Corp or Runner), a difficulty, each side's identity, and
optionally a seed (the same seed always deals the same opening hands), then **New game**.

### Playing, briefly

- **Your turn:** click a card in your hand or on the table to see what you can do with it.
  The buttons at bottom right are the basic actions. **End Turn** spends any clicks you have
  left on credits, and needs a second click to confirm.
- **Runner:** the **Run on …** button under each server starts a run. During a run the panel
  on the left shows the ice, your icebreakers' break and boost buttons, and why a breaker
  can't act. The big button continues the run.
- **Corp:** when the AI Runner runs, the run panel asks whether to rez the ice it approaches,
  and whether to rez cards in the server before it gets in.
- **⚙ menu** (top right): History (the full log), Rewind to the start of your turn, Quit.
- Hover any face-up card to see it large.

### A production build

The app is a static export:

```bash
pnpm --filter @netrunner/web build
```

```bash
npx serve apps/web/out
```

## Checks

```bash
pnpm test
```

```bash
pnpm typecheck
```

```bash
pnpm lint
```

End-to-end tests (Playwright starts its own dev server on port 4300; install the browser once):

```bash
pnpm --filter @netrunner/web exec playwright install chromium
```

```bash
pnpm --filter @netrunner/web run e2e
```

Bot-vs-bot simulation, for AI balance:

```bash
pnpm sim --games 200 --seed 1
```

## Layout

- `packages/data` — card definitions
- `packages/engine` — the rules: `legalActions`, `apply`, `view` (see `packages/engine/src/cards/` for one script per card)
- `packages/ai` — the bots (`src/eval.ts`, `src/policy/`) and the sim harness
- `apps/web` — the Next.js app
- `docs/` — status of cards (`CARD_STATUS.md`), rules simplifications (`RULES_QUESTIONS.md`), UI (`UI_STATUS.md`) and AI (`AI_STATUS.md`)

## Work in progress

Current work is on the `fix/qa-pass-bugs` branch (and branches after it). To look at the
latest state:

```bash
git switch fix/qa-pass-bugs
```

```bash
git log --oneline main..HEAD
```
