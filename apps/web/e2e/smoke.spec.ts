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
 * menu. The home screen is a character-select (`HomeScreen`): the side and
 * difficulty toggles are title-cased buttons and the start button is "Jack
 * in"; each side's identity is a radiogroup of portraits, left on its default
 * (the starter identities) here. The opponent's actions surface as toasts, but the human's own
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
  await page.getByRole("button", { name: "Runner", exact: true }).click();
  await page.getByRole("button", { name: "Normal", exact: true }).click();
  await page.getByPlaceholder("random").fill("29");
  await page.getByRole("button", { name: "Jack in" }).click();

  await expect(page.getByRole("button", { name: "Game menu" })).toBeVisible();
  // Before turn 1 the Corp AI answers its mulligan (it keeps on this seed),
  // then the Runner is asked: keep, so the opening below stays the same.
  await page.getByRole("button", { name: "Keep hand" }).click();
  // The Corp AI's opening turn plays out on a timer (paced reveal, spec
  // §10.3) before control returns to us — "Choose an action" only appears
  // once that's finished and it's genuinely the Runner's turn, so wait for
  // it before opening the drawer rather than racing the reveal. Each move
  // holds the screen for a second or two, so the whole turn takes a while.
  await expect(page.getByText("Choose an action")).toBeVisible({ timeout: 20_000 });

  await openHistory(page);
  await expect(page.getByTestId("history-log")).toContainText("Your turn begins.");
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
  expect(logAfter).toContain("You drew");
  expect(logAfter).toContain('Whitespace fired "If the Runner has 6 credits or less, end the run".');
  await page.getByRole("button", { name: "Close" }).click();

  // Board update: HQ (the Corp's hand) is still rendered as face-down cards to the Runner.
  await expect(page.getByRole("img", { name: "Corp's hand" })).toBeVisible();
});

test("a selected card's menu closes from its Close button", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Runner", exact: true }).click();
  await page.getByPlaceholder("random").fill("1");
  await page.getByRole("button", { name: "Jack in" }).click();
  await page.getByRole("button", { name: "Keep hand" }).click();
  await expect(page.getByText("Choose an action")).toBeVisible();

  // The last card in the fan is the top one, so no neighbor overlaps its center.
  await page.getByTestId("hand").getByRole("button").last().click();
  const close = page.getByRole("button", { name: "Close" });
  await expect(close).toBeVisible();
  // The card's action has a tip, which opens to the right of its button rather than over the menu's other buttons.
  const action = page.getByRole("button", { name: /^(Install|Play) / }).first();
  await action.hover();
  const actionTip = page.getByRole("tooltip");
  await expect(actionTip).toBeVisible();
  const [actionBox, actionTipBox] = [(await action.boundingBox())!, (await actionTip.boundingBox())!];
  expect(actionTipBox.x).toBeGreaterThanOrEqual(actionBox.x + actionBox.width);
  // Playwright refuses to click an element another one covers — the full-width top band once did.
  await close.click();
  await expect(close).not.toBeVisible();
});

test("the glossary opens from the table, searches, and opens at a readout's term", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Runner", exact: true }).click();
  await page.getByPlaceholder("random").fill("1");
  await page.getByRole("button", { name: "Jack in" }).click();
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

test("a card shown large has a key beside it, and ? opens the glossary at its type", async ({ page }) => {
  // Seed 29 as in the first test: Remote 1's Whitespace is rezzed when the run approaches it.
  await page.goto("/");
  await page.getByRole("button", { name: "Runner", exact: true }).click();
  await page.getByRole("button", { name: "Normal", exact: true }).click();
  await page.getByPlaceholder("random").fill("29");
  await page.getByRole("button", { name: "Jack in" }).click();
  await page.getByRole("button", { name: "Keep hand" }).click();
  await expect(page.getByText("Choose an action")).toBeVisible();
  const key = page.getByText("Press ? for the glossary").locator("..");

  // A basic action's tip says what it does, and opens to the left of the stacked controls rather than over them.
  const draw = page.getByRole("button", { name: "Draw 1 card" });
  await draw.hover();
  const drawTip = page.getByRole("tooltip");
  await expect(drawTip).toContainText("draw the top card of your stack");
  const [drawBox, drawTipBox] = [(await draw.boundingBox())!, (await drawTip.boundingBox())!];
  expect(drawTipBox.x + drawTipBox.width).toBeLessThanOrEqual(drawBox.x);

  // A card in the hand: its key names what it costs.
  await page.getByTestId("hand").getByRole("button").last().hover();
  await expect(key).toContainText(/(Install|Play) cost\./);

  // Once Whitespace is rezzed and the run is over (the ice the run tunnel faces doesn't zoom), its key on the
  // board explains its stats, fits in the window, and sits beside the zoomed card, not over it.
  await page.getByRole("button", { name: "Run on Remote 1" }).click();
  // The run's Continue says what it does, and its tip doesn't get in the way of pressing it.
  const continueButton = page.getByRole("button", { name: "Continue (resolve unbroken subroutines)" });
  await continueButton.hover();
  await expect(page.getByRole("tooltip")).toContainText("fires now");
  await continueButton.click();
  await expect(page.getByText("Unbroken:", { exact: false })).toHaveCount(0);
  await expect(page.getByText("Whitespace's subroutines")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Whitespace", exact: true })
    .or(page.getByRole("img", { name: "Whitespace", exact: true }))
    .first()
    .hover();
  await expect(key).toContainText("Rez cost.");
  await expect(key).toContainText("Strength.");
  await expect(key).toContainText("Subroutines.");
  const keyBox = (await key.boundingBox())!;
  const cardBox = (await key.locator("xpath=preceding-sibling::*[1] | following-sibling::*[1]").first().boundingBox())!;
  const viewport = page.viewportSize()!;
  expect(keyBox.y).toBeGreaterThanOrEqual(0);
  expect(keyBox.y + keyBox.height).toBeLessThanOrEqual(viewport.height);
  expect(keyBox.x + keyBox.width <= cardBox.x || cardBox.x + cardBox.width <= keyBox.x).toBe(true);

  await page.keyboard.press("?");
  await expect(page.locator("#glossary-ice")).toBeFocused();

  // K turns the key off, and "Show card key" in the ⚙ menu turns it back on.
  await page.keyboard.press("Escape");
  await expect(page.locator("#glossary-ice")).toHaveCount(0);
  await page.mouse.move(0, 0);
  await page
    .getByRole("button", { name: "Whitespace", exact: true })
    .or(page.getByRole("img", { name: "Whitespace", exact: true }))
    .first()
    .hover();
  await expect(key).toBeVisible();
  await page.keyboard.press("k");
  await expect(key).toHaveCount(0);
  await page.getByRole("button", { name: "Game menu" }).click();
  const showKey = page.getByRole("button", { name: "Show card key" });
  await expect(showKey).toHaveAttribute("aria-pressed", "false");
  await showKey.click();
  await expect(showKey).toHaveAttribute("aria-pressed", "true");
});

test("home screen renders and offers the core new-game controls", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Corp", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Runner", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Jack in" })).toBeVisible();

  // Each side picks its identity from a roster of every identity for that
  // side, opening on the starter one (lib/deck.ts's `identityRoster`).
  const runnerRoster = page.getByRole("radiogroup", { name: "Runner identity" });
  await expect(runnerRoster.getByRole("radio", { name: "The Catalyst: Convention Breaker" })).toBeChecked();
  await expect(page.getByRole("radiogroup", { name: "Corp identity" }).getByRole("radio", { name: "The Syndicate: Profit over Principle" })).toBeChecked();

  // Picking another identity swaps in its ability and the deck it plays.
  await runnerRoster.getByRole("radio", { name: "Zahya Sadeghi: Versatile Smuggler" }).click();
  await expect(runnerRoster.getByRole("radio", { name: "Zahya Sadeghi: Versatile Smuggler" })).toBeChecked();
  await expect(page.getByRole("heading", { name: "Zahya Sadeghi" })).toBeVisible();
  await expect(page.getByText("Stolen Goods")).toBeVisible();
});
