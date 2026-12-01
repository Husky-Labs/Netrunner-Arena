import { expect, test, type Page } from "@playwright/test";

/**
 * Phones are portrait only (issue #14): a phone held sideways sees "Best
 * played in portrait" over the whole app (`RotateToPortrait`), and turning
 * back carries on where you were. A touch screen, as on a phone or iPad.
 */
test.use({ hasTouch: true });

const PHONES_SIDEWAYS = [
  { width: 812, height: 375 },
  { width: 844, height: 390 },
  { width: 932, height: 430 },
];
const NO_OVERLAY = [
  { width: 390, height: 844 },
  { width: 1024, height: 768 },
  { width: 1180, height: 820 },
];

const overlay = (page: Page) => page.getByRole("dialog", { name: "Best played in portrait" });

/** Points across the whole viewport that land on anything other than the overlay. */
const uncovered = (page: Page) =>
  page.evaluate(() => {
    const cover = document.querySelector(".rotate-overlay")!;
    const misses: string[] = [];
    for (const fx of [0.02, 0.25, 0.5, 0.75, 0.98])
      for (const fy of [0.02, 0.25, 0.5, 0.75, 0.98]) {
        const hit = document.elementFromPoint(innerWidth * fx, innerHeight * fy);
        if (!hit || !cover.contains(hit)) misses.push(`${fx},${fy}`);
      }
    return misses;
  });

for (const viewport of PHONES_SIDEWAYS) {
  test(`a phone held sideways sees only the overlay at ${viewport.width}×${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await expect(overlay(page)).toBeVisible();
    await expect(overlay(page)).toContainText("Turn your phone upright");
    expect(await uncovered(page)).toEqual([]);
    // The home screen is still there underneath, but hidden, so nothing behind can be reached.
    await expect(page.getByRole("button", { name: "Jack in" })).toBeHidden();
    await expect(overlay(page)).toBeFocused();
    // Tab can't reach a control behind it. (Next's dev tools button, only in `next dev`, sits outside the app.)
    await page.keyboard.press("Tab");
    const focused = await page.evaluate(() => {
      const active = document.activeElement!;
      return active === document.body || active.closest(".rotate-overlay") || active.tagName === "NEXTJS-PORTAL" ? null : active.outerHTML.slice(0, 120);
    });
    expect(focused).toBeNull();
  });
}

for (const viewport of NO_OVERLAY) {
  test(`no overlay at ${viewport.width}×${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Jack in" })).toBeVisible();
    await expect(overlay(page)).toBeHidden();
  });
}

test("turning a phone sideways mid-game and back carries on where you were", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Runner", exact: true }).click();
  await page.getByRole("button", { name: "Normal", exact: true }).click();
  await page.getByPlaceholder("random").fill("29");
  await page.getByRole("button", { name: "Jack in" }).click();
  await page.getByRole("button", { name: "Keep hand" }).click();
  await expect(page.getByText("Choose an action")).toBeVisible({ timeout: 20_000 });
  // Dispatched, since a tip left up by an earlier tap can sit over it in portrait.
  await page.getByRole("button", { name: "Draw 1 card" }).dispatchEvent("click");
  await expect(page.getByText("3 Clicks Remaining")).toBeVisible();

  await page.setViewportSize({ width: 844, height: 390 });
  await expect(overlay(page)).toBeVisible();
  expect(await uncovered(page)).toEqual([]);
  await expect(page.getByText("3 Clicks Remaining")).toBeHidden();
  // The game's keyboard shortcuts don't reach the hidden table.
  await page.keyboard.press("Escape");

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(overlay(page)).toBeHidden();
  await expect(page.getByText("3 Clicks Remaining")).toBeVisible();
  await expect(page.getByText("Choose an action")).toBeVisible();

  // Focus comes back to a turn button, though turning sideways lays the table out again and remounts it.
  const draw = page.getByRole("button", { name: "Draw 1 card" });
  await draw.focus();
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(overlay(page)).toBeFocused();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(draw).toBeFocused();
});

test("focus goes back where it was when the phone turns upright again", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const seed = page.getByPlaceholder("random");
  await seed.focus();
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(overlay(page)).toBeFocused();
  await expect(overlay(page)).toHaveAttribute("aria-modal", "true");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(seed).toBeFocused();
  await expect.poll(() => page.locator(".rotate-overlay").getAttribute("aria-modal")).toBeNull();
});
