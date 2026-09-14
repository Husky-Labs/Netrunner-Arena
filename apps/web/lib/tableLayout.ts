/**
 * Pure sizing math for the Arena-style table (`app/page.tsx`), kept free of
 * React and the DOM so it can be unit tested. The table never scrolls:
 * instead of letting a crowded zone overflow, each zone asks for the largest
 * card size at which its current contents still fit the space it has, so
 * cards shrink as a zone fills up and grow back as it empties.
 */

/** NetrunnerDB card scans are 300×419 — height ÷ width. */
export const CARD_ASPECT = 419 / 300;

/** Bounds for installed (board) cards, in px. */
export const BOARD_CARD_MIN = 40;
// High enough that a big monitor's tall halves actually fill with card
// rather than capping out early; on laptop and 1080p screens the fit to each
// half's height is what limits card size, not this.
export const BOARD_CARD_MAX = 200;

/** A selected hand card rises until its top is this far above its full height from the bottom edge; a hovered one also grows by `HAND_HOVER_SCALE` from its bottom (`HandFan`). */
export const HAND_LIFT_GAP = 12;
export const HAND_HOVER_SCALE = 1.04;

/** `ActionMenu` starts this far below the top edge (`page.tsx`'s `pt-10`) and stops this far above the highest a hand card rises. */
const MENU_TOP = 40;
const MENU_HAND_GAP = 16;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export interface Size {
  width: number;
  height: number;
}

/** Viewport-derived sizes for everything that isn't a battlefield card: the hand, avatars, piles, overlays. */
export interface TableMetrics {
  handCardWidth: number;
  /** How much of the hand shows above the bottom edge — the hand runs off-screen and rises on hover, like Arena's. Also the bottom band's height. */
  bottomBandHeight: number;
  avatarSize: number;
  topBandHeight: number;
  zoomWidth: number;
  stageCardWidth: number;
  /** The right-hand column holding the Runner's piles and the turn controls. */
  controlsWidth: number;
  pileWidth: number;
  /** Card width for the opponent's hand peeking in from the top edge. */
  peekWidth: number;
  /** The tallest a selected card's `ActionMenu` can be: from its spot near the top down to just above a selected or hovered hand card. */
  menuMaxHeight: number;
}

export function tableMetrics(width: number, height: number): TableMetrics {
  // Before the first measurement lands, assume a small laptop rather than rendering with zeros.
  const w = width > 0 ? width : 1280;
  const h = height > 0 ? height : 800;
  const handCardWidth = Math.round(clamp(h * 0.19, 96, 240));
  const avatarSize = Math.round(clamp(h * 0.075, 44, 84));
  const handReach = handCardWidth * CARD_ASPECT * HAND_HOVER_SCALE + HAND_LIFT_GAP;
  return {
    handCardWidth,
    bottomBandHeight: Math.round(Math.max(handCardWidth * CARD_ASPECT * 0.6, avatarSize + 34)),
    avatarSize,
    topBandHeight: avatarSize + 22,
    zoomWidth: Math.round(clamp(h * 0.3, 180, 300)),
    stageCardWidth: Math.round(clamp(h * 0.22, 120, 220)),
    controlsWidth: Math.round(clamp(w * 0.13, 168, 232)),
    pileWidth: Math.round(clamp(h * 0.06, 40, 68)),
    peekWidth: Math.round(clamp(h * 0.045, 30, 52)),
    menuMaxHeight: Math.floor(h - handReach - MENU_HAND_GAP - MENU_TOP),
  };
}

/** The CSS custom properties `CardView`'s size classes (and a few overlays) read. */
export function tableCssVars(m: TableMetrics): Record<`--${string}`, string> {
  return {
    "--hand-card-w": `${m.handCardWidth}px`,
    "--hand-visible": `${m.bottomBandHeight}px`,
    "--avatar": `${m.avatarSize}px`,
    "--zoom-w": `${m.zoomWidth}px`,
    "--stage-card-w": `${m.stageCardWidth}px`,
    "--pile-w": `${m.pileWidth}px`,
    "--peek-w": `${m.peekWidth}px`,
    "--menu-max-h": `${m.menuMaxHeight}px`,
  };
}

/**
 * Largest width in [min, max] for which `fits` holds, to within half a
 * pixel. `fits` must be monotone (true for every width below some
 * threshold). Returns `min` when nothing fits, so a hopelessly crowded zone
 * degrades to tiny cards rather than to no cards.
 */
export function largestFitting(fits: (cardWidth: number) => boolean, min: number, max: number): number {
  if (fits(max)) return max;
  let lo = min;
  let hi = max;
  while (hi - lo > 0.5) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) lo = mid;
    else hi = mid;
  }
  return Math.floor(lo);
}

/** The largest card width at which `measure`'s content fits inside `box`. An unmeasured (zero) box gets `min`. */
export function fitCardWidth(measure: (cardWidth: number) => Size, box: Size, min: number, max: number): number {
  if (box.width <= 0 || box.height <= 0) return min;
  return largestFitting((w) => {
    const size = measure(w);
    return size.width <= box.width && size.height <= box.height;
  }, min, max);
}

/** Mirrors `ServerTile`'s classes: `gap-3` between columns, `gap-1` inside one, `p-1` plus a 1px border, a 14px label, a 22px Run button. */
export const SERVER_LAYOUT = { columnGap: 12, innerGap: 4, padding: 5, labelHeight: 14, runButtonHeight: 22 } as const;

export interface ServerColumnShape {
  /** Upright cards at the root end: a central server's own pile counts as one, plus any installed root cards. They sit side by side. */
  uprightCount: number;
  /** Installed ice, lying sideways — each is one card-width tall and one card-height wide. */
  iceCount: number;
}

export function serverRowSize(columns: readonly ServerColumnShape[], cardWidth: number, reserveRunButton: boolean): Size {
  const { columnGap, innerGap, padding, labelHeight, runButtonHeight } = SERVER_LAYOUT;
  const cardHeight = cardWidth * CARD_ASPECT;
  let width = 0;
  let height = 0;
  columns.forEach((column, i) => {
    const uprightRowWidth = column.uprightCount > 0 ? column.uprightCount * cardWidth + (column.uprightCount - 1) * innerGap : 0;
    width += Math.max(cardHeight, uprightRowWidth) + 2 * padding + (i > 0 ? columnGap : 0);

    const items: number[] = [labelHeight];
    if (column.uprightCount > 0) items.push(cardHeight);
    for (let ice = 0; ice < column.iceCount; ice++) items.push(cardWidth);
    if (reserveRunButton) items.push(runButtonHeight);
    const columnHeight = items.reduce((sum, h) => sum + h, 0) + (items.length - 1) * innerGap + 2 * padding;
    height = Math.max(height, columnHeight);
  });
  return { width, height };
}

/** Mirrors `RigArea`'s classes: `gap-1.5` between cards, `gap-8` between groups, a 14px caption plus `gap-1`. */
export const RIG_LAYOUT = { cardGap: 6, groupGap: 32, captionHeight: 18 } as const;

export interface RigShape {
  programs: number;
  hardware: number;
  resources: number;
}

/** Programs, hardware and resources side by side on one row, like the Corp's servers. Empty groups take no space. */
export function rigSize(shape: RigShape, cardWidth: number): Size {
  const { cardGap, groupGap, captionHeight } = RIG_LAYOUT;
  const groups = [shape.programs, shape.hardware, shape.resources].filter((n) => n > 0);
  if (groups.length === 0) return { width: 0, height: 0 };
  const width = groups.reduce((sum, n) => sum + n * cardWidth + (n - 1) * cardGap, 0) + (groups.length - 1) * groupGap;
  return { width, height: captionHeight + cardWidth * CARD_ASPECT };
}
