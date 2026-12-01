import { expect, test } from "@playwright/test";

/**
 * A phone on its side (issue #14), at 812×375 and 667×375. There a server with ice is taller
 * than the Corp's half even with the smallest cards, so the server row
 * scrolls inside its half (`FittedRow`) with each Run button pinned to the
 * half's Runner-facing edge. Before that, the columns spilled into the
 * Runner's half, which is drawn on top and swallowed taps on the buttons.
 *
 * Seed 29 as in smoke.spec.ts: the Corp ices Remote 1 and installs into
 * Remote 2 on turn 1, so there are five Run buttons and one tall column.
 */
test.use({ viewport: { width: 812, height: 375 }, hasTouch: true });

for (const viewport of [
  { width: 812, height: 375 },
  { width: 667, height: 375 },
]) {
  test(`every Run button takes a tap in phone landscape at ${viewport.width}×${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await page.getByRole("button", { name: "Runner", exact: true }).click();
    await page.getByRole("button", { name: "Normal", exact: true }).click();
    await page.getByPlaceholder("random").fill("29");
    await page.getByRole("button", { name: "Jack in" }).click();
    await page.getByRole("button", { name: "Keep hand" }).click();
    await expect(page.getByText("Choose an action")).toBeVisible({ timeout: 20_000 });
    // The first-game hint (left) and the Corp's turn recap (right) are cards over the table that stay until
    // dismissed; they aren't what this checks.
    const noHints = page.getByRole("button", { name: "No more hints" });
    if (await noHints.isVisible()) await noHints.click();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "Don't show again" })).toHaveCount(0);

    const runButtons = page.getByRole("button", { name: /^Run on / });
    await expect(runButtons).toHaveCount(5);

    // The centre and four points near the corners of each button hit the button itself. Polled, since the
    // Corp's turn toasts fade out over the left of the table.
    await expect
      .poll(
        () =>
          runButtons.evaluateAll((buttons) =>
            buttons.flatMap((button) => {
              const r = button.getBoundingClientRect();
              const points: [number, number][] = [
                [0.5, 0.5],
                [0.15, 0.25],
                [0.85, 0.25],
                [0.15, 0.75],
                [0.85, 0.75],
              ];
              return points
                .filter(([fx, fy]) => !button.contains(document.elementFromPoint(r.left + r.width * fx, r.top + r.height * fy)))
                .map(([fx, fy]) => `${button.getAttribute("aria-label")} at ${fx},${fy}`);
            })
          ),
        { timeout: 15_000 }
      )
      .toEqual([]);

    // A real tap at a button's centre starts a run.
    const hq = page.getByRole("button", { name: "Run on HQ" });
    const box = (await hq.boundingBox())!;
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page.getByText(/accessed from HQ/i)).toBeVisible();
  });
}

/**
 * The first-game hint in phone landscape. Beside the table it sits at the left; while a card's menu is up it folds
 * to a tab at the top right, and opened from there it overlaps the turn controls and the Runner's piles, which used to
 * be drawn over it and took the taps meant for Got it.
 */
for (const viewport of [
  { width: 812, height: 375 },
  { width: 932, height: 430 },
]) {
  test(`the first-game hint's buttons take a tap in phone landscape at ${viewport.width}×${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await page.getByRole("button", { name: "Runner", exact: true }).click();
    await page.getByRole("button", { name: "Normal", exact: true }).click();
    await page.getByPlaceholder("random").fill("29");
    await page.getByRole("button", { name: "Jack in" }).click();
    await page.getByRole("button", { name: "Keep hand" }).click();
    await expect(page.getByText("Choose an action")).toBeVisible({ timeout: 20_000 });

    const hint = page.getByRole("complementary", { name: "Hint" });
    // Each of the hint's buttons is what a tap at its centre lands on. Polled, since toasts fade out over the table.
    const hintButtonsHit = () =>
      hint.getByRole("button").evaluateAll((buttons) =>
        buttons
          .filter((button) => {
            const r = button.getBoundingClientRect();
            return !button.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
          })
          .map((button) => button.textContent)
      );

    // Beside the table, with the Corp's turn recap still up.
    await expect(hint).toBeVisible();
    await expect(page.getByRole("button", { name: "Don't show again" })).toBeVisible();
    await expect.poll(hintButtonsHit, { timeout: 15_000 }).toEqual([]);

    // A card's menu folds it to a tab; opened from the tab it sits at the top right, over the controls and piles.
    await page.getByTestId("hand").getByRole("button").last().click();
    await expect(hint).toHaveCount(0);
    await page.getByRole("button", { name: /^Show hint/ }).click();
    await expect(hint).toBeVisible();
    await expect.poll(hintButtonsHit, { timeout: 15_000 }).toEqual([]);

    const title = await hint.getByText(/^Hint ·/).textContent();
    const gotIt = hint.getByRole("button", { name: "Got it" });
    const box = (await gotIt.boundingBox())!;
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    // That hint is dismissed for good: the discard pile's key didn't open, and the next hint (if any) is a different one.
    await expect(page.getByText(/Your discard pile/)).toBeHidden();
    await expect(hint.getByText(title!, { exact: true })).toHaveCount(0);
  });
}
