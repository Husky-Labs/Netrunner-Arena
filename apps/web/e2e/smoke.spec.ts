import { expect, test, type Page } from "@playwright/test";

/**
 * e2e smoke (spec §12.7): "start a game, play three turns as Runner
 * including a run with an encounter, assert the log and board update. Not
 * a rules test; a wiring test." With seed 29, Runner/Normal and the default
 * starter decks (lib/deck.ts), the Corp installs an ice (Whitespace) on
 * Remote 1 on turn 1 and an agenda behind it, and rezzes Whitespace when it's
 * approached — deterministic given
 * the fixed seed and decks, so running on Remote 1 always produces a real ice
 * encounter here. It depends on the Corp bot's opening and the decks, so a
 * change to either can move it.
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
  await page.getByPlaceholder("random").fill("29");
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
  await expect(page.getByTestId("history-log")).toContainText("The Runner's turn begins.");
  const logBefore = await page.getByTestId("history-log").innerText();
  await page.getByRole("button", { name: "Close" }).click();

  await page.getByRole("button", { name: "Draw 1 card" }).click();

  await page.getByRole("button", { name: "Run on Remote 1" }).click();

  // A real encounter: Whitespace's subroutine list renders with break state.
  // The Runner has no breakers, so both of its subroutines are unbroken.
  await expect(page.getByText("Whitespace's subroutines")).toBeVisible();
  await expect(page.getByText("Unbroken:", { exact: false })).toHaveCount(2);

  await page.getByRole("button", { name: "Continue (resolve unbroken subroutines)" }).click();

  // Whitespace's first subroutine takes 3 of the Runner's 5 credits, so its
  // second (6 credits or less) ends the run. Subroutine resolution is paced
  // (spec §10.3) rather than instant, and each line reads "Resolved:" as it's
  // revealed — a count rather than visibility, so the half-revealed state
  // (one line still "Unbroken:") retries instead of tripping strict mode, until
  // the reveal finishes, the run completes, and the encounter stage unmounts.
  await expect(page.getByText("Unbroken:", { exact: false })).toHaveCount(0);

  await openHistory(page);
  await expect(page.getByTestId("history-log")).toContainText("The run on Remote 1 was unsuccessful.");
  const logAfter = await page.getByTestId("history-log").innerText();
  expect(logAfter.length).toBeGreaterThan(logBefore.length);
  expect(logAfter).toContain("The Runner drew");
  expect(logAfter).toContain('Whitespace fired "If the Runner has 6 credits or less, end the run".');
  await page.getByRole("button", { name: "Close" }).click();

  // Board update: HQ (the Corp's hand) is still rendered as face-down cards to the Runner.
  await expect(page.getByRole("img", { name: "Corp's hand" })).toBeVisible();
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

test("the glossary opens from the table, searches, and opens at a readout's term", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "runner", exact: true }).click();
  await page.getByPlaceholder("random").fill("1");
  await page.getByRole("button", { name: "New game" }).click();
  await page.getByRole("button", { name: "Keep hand" }).click();
  await expect(page.getByText("Choose an action")).toBeVisible();

  const glossaryButton = page.getByRole("button", { name: "Glossary", exact: true });
  await glossaryButton.click();
  const search = page.getByRole("searchbox", { name: "Search the glossary" });
  await expect(search).toBeFocused();
  await search.fill("brain damage");
  await expect(page.getByTestId("glossary-list").getByRole("heading", { name: "Core damage" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(search).not.toBeVisible();
  await expect(glossaryButton).toBeFocused();

  // The Tags tile's tip ends in "Learn more", which opens the glossary at Tags.
  await page.getByText("Tags", { exact: true }).hover();
  await page.getByRole("tooltip").getByText("Learn more ›").click();
  await expect(page.locator("#glossary-tags")).toBeFocused();
  await page.keyboard.press("Escape");

  // With the keyboard, ? on the focused tile does the same, and closing returns focus to the tile.
  const tagsTile = page.locator("[aria-describedby]", { hasText: "Tags" });
  await tagsTile.focus();
  await page.keyboard.press("?");
  await expect(page.locator("#glossary-tags")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(tagsTile).toBeFocused();
});

test("home screen renders and offers the core new-game controls", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "corp", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "runner", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "New game" })).toBeVisible();
});
