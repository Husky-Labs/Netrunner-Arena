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
