/**
 * Keeps a menu that a click just opened from taking the rest of that click.
 * A card's menu opens on the first click of a double-click, and its buttons
 * can open right under the pointer, so the second click would fire one the
 * player never read. Only for buttons that take a game action: one that just
 * closes the menu or part of it should act on every click.
 *
 * Two rules, since neither covers every case alone:
 * - For `MENU_ARMING_MS` after opening, pointer clicks are ignored. This
 *   catches an ordinary double-click whatever the browser reports for it
 *   (a touch double-tap, say, counts each tap as a single click).
 * - After that, the menu's first pointer click is still ignored if it's the
 *   second or later click of a sequence (`detail > 1`), which covers a
 *   double-click interval set slower than the delay. Only the first click is
 *   checked this way, so clicking again quickly never keeps a button dead.
 *
 * Keyboard activation (Enter or Space on a focused button) arrives as a
 * click with `detail` 0 and always acts at once.
 */
export const MENU_ARMING_MS = 400;

/** When a menu opened, and whether a pointer click has reached it since. */
export type MenuArming = { openedAt: number; clicked: boolean };

export function armMenu(now: number): MenuArming {
  return { openedAt: now, clicked: false };
}

/** Whether to ignore a click on one of the menu's buttons. `detail` is the click event's; records the click on `arming`. */
export function isStrayMenuClick(arming: MenuArming, detail: number, now: number): boolean {
  if (detail === 0) return false;
  const firstClick = !arming.clicked;
  arming.clicked = true;
  return now - arming.openedAt < MENU_ARMING_MS || (detail > 1 && firstClick);
}
