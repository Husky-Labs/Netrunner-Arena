import { expect, test } from "@playwright/test";

/**
 * e2e smoke (spec §12.7): "start a game, play three turns as Runner
 * including a run with an encounter, assert the log and board update. Not
 * a rules test; a wiring test." Seed 1 with Runner/Normal is hand-verified
 * (see docs/UI_STATUS.md) to have the Corp install an ice (Ping) on
 * Archives on turn 1 — deterministic given the fixed seed and the fixed
 * round-robin starter decks (lib/deck.ts), so running on Archives always
 * produces a real ice encounter here.
 */
test("play as Runner: draw, run into an encounter, resolve it, and see the log/board update", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Netrunner vs. AI" })).toBeVisible();
  await page.getByRole("button", { name: "runner", exact: true }).click();
  await page.getByRole("button", { name: "normal", exact: true }).click();
  await page.getByPlaceholder("random").fill("1");
  await page.getByRole("button", { name: "New game" }).click();

  await expect(page.getByText("you are Runner")).toBeVisible();
  // The Corp AI's opening turn already ran by the time control returns to us.
  await expect(page.getByText("turn begins — Runner")).toBeVisible();

  const logBefore = await page.locator("text=Log").locator("..").innerText();

  await page.getByRole("button", { name: "Draw 1 card" }).click();
  await expect(page.getByText("runner drew", { exact: false })).toBeVisible();

  await page.getByRole("button", { name: "Run on Archives" }).click();

  // A real encounter: Ping's subroutine list renders with break state.
  await expect(page.getByText("Ping's subroutines")).toBeVisible();
  await expect(page.getByText("Unbroken:", { exact: false })).toBeVisible();

  await page.getByRole("button", { name: "Continue (resolve unbroken subroutines)" }).click();

  await expect(page.getByText("run ends", { exact: false })).toBeVisible();
  await expect(page.getByText("run complete", { exact: false })).toBeVisible();

  const logAfter = await page.locator("text=Log").locator("..").innerText();
  expect(logAfter.length).toBeGreaterThan(logBefore.length);

  // Board update: HQ (the Corp's hand) is still rendered as face-down cards to the Runner.
  await expect(page.getByRole("button", { name: "Face-down card" }).first()).toBeVisible();
});

test("home screen renders and offers the core new-game controls", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "corp", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "runner", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "New game" })).toBeVisible();
});
