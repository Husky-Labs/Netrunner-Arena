import { expect, test, type Page } from "@playwright/test";

/**
 * e2e smoke (spec §12.7): "start a game, play three turns as Runner
 * including a run with an encounter, assert the log and board update. Not
 * a rules test; a wiring test." With seed 1 and Runner/Normal, the Corp
 * installs an ice (Ping) on Remote 1 on turn 1 and an agenda behind it, and
 * rezzes Ping when it's approached — deterministic given the fixed seed and
 * the fixed round-robin starter decks (lib/deck.ts), so running on Remote 1
 * always produces a real ice encounter here. It depends on the Corp bot's
 * opening, so a change to the bot can move it.
 *
 * Servers are columns on the table with a small "Run" button each, whose
 * accessible name is still "Run on X" (a real `<button>` rather than the
 * column itself — see ServerTile.tsx's own comment on why). The full log
 * lives in a `HistoryDrawer`, opened by the History button beside the ⚙
 * menu. The opponent's actions surface as toasts, but the human's own
 * (turn-begins, draw, run-ends/complete) never do, so those are checked in
 * the drawer.
 *
 * Button names this test relies on are kept deliberately unique: the Stack
 * pile and credit badge are shortcuts for "Draw 1 card"/"Gain 1 [credit]"
 * but are named for the pile/credits instead, so `getByRole` stays strict.
 * Only the one button is named "History"; the drawer's own title is plain text.
 */
async function openHistory(page: Page) {
  await page.getByRole("button", { name: "History", exact: true }).click();
}

test("play as Runner: draw, run into an encounter, resolve it, and see the log/board update", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Netrunner vs. AI" })).toBeVisible();
  await page.getByRole("button", { name: "runner", exact: true }).click();
  await page.getByRole("button", { name: "normal", exact: true }).click();
  await page.getByPlaceholder("random").fill("1");
  await page.getByRole("button", { name: "New game" }).click();

  await expect(page.getByRole("button", { name: "Game menu" })).toBeVisible();
  // Before turn 1 the Corp AI answers its mulligan (it keeps on this seed),
  // then the Runner is asked: keep, so the opening below stays the same.
  await page.getByRole("button", { name: "Keep hand" }).click();
  // The Corp AI's opening turn plays out on a timer (paced reveal, spec
  // §10.3) before control returns to us — "Choose an action" only appears
  // once that's finished and it's genuinely the Runner's turn, so wait for
  // it before opening the drawer rather than racing the reveal.
  await expect(page.getByText("Choose an action")).toBeVisible();

  await openHistory(page);
  await expect(page.getByTestId("history-log")).toContainText("turn begins — Runner");
  const logBefore = await page.getByTestId("history-log").innerText();
  await page.getByRole("button", { name: "Close" }).click();

  await page.getByRole("button", { name: "Draw 1 card" }).click();

  await page.getByRole("button", { name: "Run on Remote 1" }).click();

  // A real encounter: Ping's subroutine list renders with break state.
  await expect(page.getByText("Ping's subroutines")).toBeVisible();
  await expect(page.getByText("Unbroken:", { exact: false })).toBeVisible();

  await page.getByRole("button", { name: "Continue (resolve unbroken subroutines)" }).click();

  // Subroutine resolution is paced (spec §10.3) rather than instant — this
  // is a web-first assertion, so Playwright retries until the (short,
  // ~500ms) reveal finishes, the run actually completes, and the
  // encounter stage it belongs to unmounts.
  await expect(page.getByText("Unbroken:", { exact: false })).not.toBeVisible();

  await openHistory(page);
  await expect(page.getByTestId("history-log")).toContainText("run complete");
  const logAfter = await page.getByTestId("history-log").innerText();
  expect(logAfter.length).toBeGreaterThan(logBefore.length);
  expect(logAfter).toContain("runner drew");
  expect(logAfter).toContain("run ends");
  await page.getByRole("button", { name: "Close" }).click();

  // Board update: HQ (the Corp's hand) is still rendered as face-down cards to the Runner.
  await expect(page.getByRole("button", { name: "Face-down card" }).first()).toBeVisible();
});

test("a selected card's menu closes from its Close button", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "runner", exact: true }).click();
  await page.getByPlaceholder("random").fill("1");
  await page.getByRole("button", { name: "New game" }).click();
  await page.getByRole("button", { name: "Keep hand" }).click();
  await expect(page.getByText("Choose an action")).toBeVisible();

  // The last card in the fan is the top one, so no neighbor overlaps its center.
  await page.getByTestId("hand").getByRole("button").last().click();
  const close = page.getByRole("button", { name: "Close" });
  await expect(close).toBeVisible();
  // Playwright refuses to click an element another one covers — the full-width top band once did.
  await close.click();
  await expect(close).not.toBeVisible();
});

test("home screen renders and offers the core new-game controls", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "corp", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "runner", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "New game" })).toBeVisible();
});
