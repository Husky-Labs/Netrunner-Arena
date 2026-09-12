import { expect, test } from "@playwright/test";

/**
 * e2e smoke (spec §12.7): "start a game, play three turns as Runner
 * including a run with an encounter, assert the log and board update. Not
 * a rules test; a wiring test." Seed 1 with Runner/Normal is hand-verified
 * (see docs/UI_STATUS.md) to have the Corp install an ice (Ping) on
 * Archives on turn 1 — deterministic given the fixed seed and the fixed
 * round-robin starter decks (lib/deck.ts), so running on Archives always
 * produces a real ice encounter here.
 *
 * Rewritten for the Phase 1 redesign (see docs/UI_STATUS.md): servers are
 * now clickable tiles rather than dedicated "Run on X" buttons, and the
 * log moved from a permanently-visible panel into a togglable
 * `HistoryDrawer`. The "Run on Archives" accessible name still resolves to
 * a real `<button>` (the tile's small "Run ▸" badge, not the tile itself —
 * see ServerTile.tsx's own comment on why: a click landing on the tile's
 * bounding-box center, which is what Playwright's default `.click()`
 * targets, lands on the installed ice once one exists, and `CardView`
 * stops that click from bubbling up), so the click itself is unchanged.
 *
 * Rewritten again when the board's permanently-visible "Recent" log list
 * was replaced by stacking toasts (Toasts.tsx) for the OPPONENT's actions
 * only — the human's own actions (turn-begins, draw, run-ends/complete)
 * never toast, so text for those now only ever appears in the
 * `HistoryDrawer`, not anywhere else on the page. Assertions that used to
 * read that text straight off the board now open the drawer to check it.
 */
test("play as Runner: draw, run into an encounter, resolve it, and see the log/board update", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Netrunner vs. AI" })).toBeVisible();
  await page.getByRole("button", { name: "runner", exact: true }).click();
  await page.getByRole("button", { name: "normal", exact: true }).click();
  await page.getByPlaceholder("random").fill("1");
  await page.getByRole("button", { name: "New game" }).click();

  await expect(page.getByText("you are Runner")).toBeVisible();
  // The Corp AI's opening turn plays out on a timer (paced reveal, spec
  // §10.3) before control returns to us — "Choose an action" only appears
  // once that's finished and it's genuinely the Runner's turn, so wait for
  // it before opening the drawer rather than racing the reveal.
  await expect(page.getByText("Choose an action")).toBeVisible();

  await page.getByRole("button", { name: "History" }).click();
  await expect(page.getByTestId("history-log")).toContainText("turn begins — Runner");
  const logBefore = await page.getByTestId("history-log").innerText();
  await page.getByRole("button", { name: "Close" }).click();

  await page.getByRole("button", { name: "Draw 1 card" }).click();

  await page.getByRole("button", { name: "Run on Archives" }).click();

  // A real encounter: Ping's subroutine list renders with break state.
  await expect(page.getByText("Ping's subroutines")).toBeVisible();
  await expect(page.getByText("Unbroken:", { exact: false })).toBeVisible();

  await page.getByRole("button", { name: "Continue (resolve unbroken subroutines)" }).click();

  // Subroutine resolution is paced (spec §10.3) rather than instant — this
  // is a web-first assertion, so Playwright retries until the (short,
  // ~500ms) reveal finishes, the run actually completes, and the
  // encounter panel it belongs to unmounts.
  await expect(page.getByText("Unbroken:", { exact: false })).not.toBeVisible();

  await page.getByRole("button", { name: "History" }).click();
  await expect(page.getByTestId("history-log")).toContainText("run complete");
  const logAfter = await page.getByTestId("history-log").innerText();
  expect(logAfter.length).toBeGreaterThan(logBefore.length);
  expect(logAfter).toContain("runner drew");
  expect(logAfter).toContain("run ends");
  await page.getByRole("button", { name: "Close" }).click();

  // Board update: HQ (the Corp's hand) is still rendered as face-down cards to the Runner.
  await expect(page.getByRole("button", { name: "Face-down card" }).first()).toBeVisible();
});

test("home screen renders and offers the core new-game controls", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "corp", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "runner", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "New game" })).toBeVisible();
});
