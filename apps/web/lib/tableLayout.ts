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

/** One player's readout (`PlayerAvatar`): portrait, credit badge, name, stat tiles and score line. All px. */
export interface ReadoutMetrics {
  portrait: number;
  /** Font sizes: the credit number, a stat tile's number, the small uppercase labels (and score chips), the identity's title and subtitle. */
  credits: number;
  stat: number;
  label: number;
  title: number;
  subtitle: number;
  /** The readout's spacing unit: the gap between its rows, and a tile's vertical padding. */
  gap: number;
  pip: number;
  scoreHeight: number;
  /** How far the credit badge hangs below the portrait. */
  badgeOverhang: number;
  /** The readout's full height, badge included. */
  height: number;
  maxWidth: number;
}

/** A window this tall gets the readout the design called for: a 120px portrait, 26px credits, 22px stat numbers, 11px labels. */
export const READOUT_DESIGN_HEIGHT = 941;
const TITLE_LEADING = 1.25;

/** Mirrors `PlayerAvatar`'s classes, which read these sizes back through `readoutCssVars`. */
export function readoutMetrics(scale: number): ReadoutMetrics {
  const px = (design: number, min = 0) => Math.max(min, Math.round(design * scale));
  const portrait = px(120);
  const credits = px(26);
  const stat = px(22);
  const label = px(11, 10);
  const title = px(20, 13);
  const subtitle = px(13, 11);
  const gap = px(4, 2);
  const pip = px(7, 5);
  const scoreHeight = Math.round(label * 1.6);
  // The badge: a `leading-none` number, `gap / 2` padding above and below, a 2px border.
  const badgeOverhang = Math.round((credits + gap + 4) * 0.35);
  // The column beside the portrait: side label over title; the tiles (1px border, `gap` padding, number, pips, label, `gap / 2` between); the score line.
  const name = label + title * TITLE_LEADING;
  const tiles = 2 + 2 * gap + stat + gap / 2 + pip + gap / 2 + label;
  const column = name + gap + tiles + gap + scoreHeight;
  return {
    portrait,
    credits,
    stat,
    label,
    title,
    subtitle,
    gap,
    pip,
    scoreHeight,
    badgeOverhang,
    height: Math.ceil(Math.max(portrait + badgeOverhang, column)),
    maxWidth: px(480),
  };
}

export function readoutCssVars(r: ReadoutMetrics): Record<`--${string}`, string> {
  return {
    "--readout-portrait": `${r.portrait}px`,
    "--readout-credits": `${r.credits}px`,
    "--readout-stat": `${r.stat}px`,
    "--readout-label": `${r.label}px`,
    "--readout-title": `${r.title}px`,
    "--readout-subtitle": `${r.subtitle}px`,
    "--readout-gap": `${r.gap}px`,
    "--readout-pip": `${r.pip}px`,
    "--readout-score-h": `${r.scoreHeight}px`,
    "--readout-overhang": `${r.badgeOverhang}px`,
    "--readout-max-w": `${r.maxWidth}px`,
  };
}

/** Viewport-derived sizes for everything that isn't a battlefield card: the hand, readouts, piles, overlays. */
export interface TableMetrics {
  handCardWidth: number;
  /** How much of the hand shows above the bottom edge — the hand runs off-screen and rises on hover, like Arena's. Also the bottom band's height. */
  bottomBandHeight: number;
  topBandHeight: number;
  /** Your readout, at the bottom. */
  readout: ReadoutMetrics;
  /** The opponent's readout, at the top. */
  opponentReadout: ReadoutMetrics;
  zoomWidth: number;
  /** Each battlefield half's height: what the grid's two `1fr` rows share once the bands and midline are taken. */
  halfHeight: number;
  /** The run stage's current ice. Small enough that the stage at rest (the opponent's half, less its inset) holds it with the header and footer. */
  stageCardWidth: number;
  /** The tallest the run stage grows when its subroutines and breakers need the room: from its spot at the top of the opponent's half, over the midline and your own half, to just above the bottom band. */
  stageMaxHeight: number;
  /** The right-hand column holding the Runner's piles and the turn controls. */
  controlsWidth: number;
  pileWidth: number;
  /** Card width for the opponent's hand peeking in from the top edge. */
  peekWidth: number;
  /** The tallest a selected card's `ActionMenu` can be: from its spot near the top down to just above a selected or hovered hand card. */
  menuMaxHeight: number;
}

/** `page.tsx`'s `.midline` row between the two halves. */
const MIDLINE_HEIGHT = 1;

/**
 * Mirrors `EncounterStage`'s classes: `top-1` inside the opponent's half (and
 * the same gap at its bottom at rest), `p-3` and a 1px border, a 20px header
 * row, `gap-2` between rows, and a footer of `border-t pt-2` over a
 * `BigButton` with a detail line. When it grows it stops `bandGap` above the
 * bottom band.
 */
export const STAGE_LAYOUT = { inset: 4, padding: 12, border: 1, headerHeight: 20, gap: 8, footerHeight: 64, bandGap: 8 } as const;

/** Everything in the stage but its body (the ice and the list beside it). */
export const STAGE_CHROME_HEIGHT =
  2 * STAGE_LAYOUT.padding + 2 * STAGE_LAYOUT.border + STAGE_LAYOUT.headerHeight + 2 * STAGE_LAYOUT.gap + STAGE_LAYOUT.footerHeight;

const STAGE_CARD_MIN = 64;
const STAGE_CARD_MAX = 220;

export function tableMetrics(width: number, height: number): TableMetrics {
  // Before the first measurement lands, assume a small laptop rather than rendering with zeros.
  const w = width > 0 ? width : 1280;
  const h = height > 0 ? height : 800;
  const handCardWidth = Math.round(clamp(h * 0.19, 96, 240));
  const scale = clamp(h / READOUT_DESIGN_HEIGHT, 0.7, 1.3);
  const readout = readoutMetrics(scale);
  // Every px of top band comes out of the two halves, and on a short window a
  // crowded Corp half would visibly shrink its cards. So the opponent's
  // readout gives some back: 80% of yours at 720px tall, the same from the
  // design height up.
  const opponentShrink = clamp(0.8 + (0.2 * (h - 720)) / (READOUT_DESIGN_HEIGHT - 720), 0.8, 1);
  const opponentReadout = readoutMetrics(scale * opponentShrink);
  const handReach = handCardWidth * CARD_ASPECT * HAND_HOVER_SCALE + HAND_LIFT_GAP;
  // Your readout sits `mb-3` above the bottom edge, with a little air above it.
  const bottomBandHeight = Math.round(Math.max(handCardWidth * CARD_ASPECT * 0.6, readout.height + 16));
  // The opponent's sits under `pt-2`, with a little air below it.
  const topBandHeight = opponentReadout.height + 14;
  const halfHeight = Math.max(0, (h - topBandHeight - bottomBandHeight - MIDLINE_HEIGHT) / 2);
  const { inset, bandGap } = STAGE_LAYOUT;
  const stageRestHeight = halfHeight - 2 * inset;
  const stageCardFit = (stageRestHeight - STAGE_CHROME_HEIGHT) / CARD_ASPECT;
  return {
    handCardWidth,
    bottomBandHeight,
    topBandHeight,
    readout,
    opponentReadout,
    zoomWidth: Math.round(clamp(h * 0.3, 180, 300)),
    halfHeight,
    stageCardWidth: Math.round(clamp(Math.min(h * 0.22, stageCardFit), STAGE_CARD_MIN, STAGE_CARD_MAX)),
    // Never shorter than the stage at rest, even on a window too short to leave the bands their room.
    stageMaxHeight: Math.floor(Math.max(stageRestHeight, h - topBandHeight - inset - bottomBandHeight - bandGap)),
    controlsWidth: Math.round(clamp(w * 0.13, 168, 232)),
    pileWidth: Math.round(clamp(h * 0.06, 40, 68)),
    peekWidth: Math.round(clamp(h * 0.045, 30, 52)),
    menuMaxHeight: Math.floor(h - handReach - MENU_HAND_GAP - MENU_TOP),
  };
}

/** The CSS custom properties `CardView`'s size classes (and a few overlays) read. The readouts carry their own, from `readoutCssVars`. */
export function tableCssVars(m: TableMetrics): Record<`--${string}`, string> {
  return {
    "--hand-card-w": `${m.handCardWidth}px`,
    "--hand-visible": `${m.bottomBandHeight}px`,
    "--zoom-w": `${m.zoomWidth}px`,
    "--stage-card-w": `${m.stageCardWidth}px`,
    "--stage-max-h": `${m.stageMaxHeight}px`,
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
