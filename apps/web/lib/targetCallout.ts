export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Widest a target callout gets, and the least it's worth drawing at. */
export const CALLOUT_MAX_WIDTH = 180;
const CALLOUT_MIN_WIDTH = 96;
const GAP = 16;
/** Room kept below a callout for its card and caption, so its top never pushes it off the bottom of the window. */
const CALLOUT_HEIGHT = 300;

/**
 * Where to show a card-menu action's target beside the menu instead of as a
 * frame on the table, or null to frame it where it lies. A frame is fine
 * while the card is mostly clear of the menu; once a quarter of it is under
 * the menu, the frame sits on top of the menu and reads as part of it. The
 * callout takes whichever side of the menu has more room, level with the
 * target where the window allows.
 */
export function targetCallout(target: Box, menu: Box | null, viewport: { width: number; height: number }): { left: number; top: number; width: number } | null {
  if (!menu) return null;
  const overlapX = Math.min(target.left + target.width, menu.left + menu.width) - Math.max(target.left, menu.left);
  const overlapY = Math.min(target.top + target.height, menu.top + menu.height) - Math.max(target.top, menu.top);
  if (overlapX <= 0 || overlapY <= 0 || overlapX * overlapY < 0.25 * target.width * target.height) return null;

  const leftRoom = menu.left - 2 * GAP;
  const rightRoom = viewport.width - (menu.left + menu.width) - 2 * GAP;
  const width = Math.min(CALLOUT_MAX_WIDTH, Math.max(leftRoom, rightRoom));
  if (width < CALLOUT_MIN_WIDTH) return null;
  const left = leftRoom >= rightRoom ? menu.left - GAP - width : menu.left + menu.width + GAP;
  const top = Math.max(GAP, Math.min(target.top, viewport.height - CALLOUT_HEIGHT));
  return { left, top, width };
}
