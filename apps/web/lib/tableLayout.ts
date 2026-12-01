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
/** The hand fan's outermost cards tilt this many degrees, less for a small hand (`handFanShape`). */
const HAND_MAX_ROTATE = 8;

/**
 * How far apart the hand fan's cards sit (`overlap`, left edge to left edge)
 * and how far its outermost cards tilt. The fan spreads to at most 62% of a
 * card apart, and bunches up until it fits `availableWidth`, counting the
 * tilted cards' top corners, so a big hand never spills over your readout or
 * the turn controls beside it.
 */
export function handFanShape(count: number, cardWidth: number, availableWidth: number): { overlap: number; maxRotate: number } {
  const maxRotate = Math.min(HAND_MAX_ROTATE, count * 1.5);
  if (count <= 1) return { overlap: 0, maxRotate };
  const cornerSpill = cardWidth * CARD_ASPECT * Math.sin((maxRotate * Math.PI) / 180);
  const fits = (availableWidth - cardWidth - 2 * cornerSpill) / (count - 1);
  return { overlap: Math.max(0, Math.min(cardWidth * 0.62, fits)), maxRotate };
}

/** `ActionMenu` starts this far below the top edge (`menuTop`, but the top band's height on a compact table) and stops this far above the highest a hand card rises. */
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
const READOUT_DESIGN_HEIGHT = 941;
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

/**
 * Narrow windows. The table is sized from its height first; below about
 * 1000px wide the width starts to bind, and then the readouts shrink so the
 * top band's buttons and the bottom band's hand keep their room, and the hand
 * card is capped at a share of the width. `page.tsx` also lets the readouts
 * shrink below that rather than push anything else aside.
 */

/** The Runner's stat tiles, the wider of the two readouts' (the Corp has Clicks, Agenda and Bad Pub). Link, and the Corp's Tags, only show above 0 and aren't counted. */
const READOUT_TILE_LABELS: readonly { text: string; alert: boolean }[] = [
  { text: "Clicks", alert: false },
  { text: "Agenda", alert: false },
  { text: "MU", alert: false },
  { text: "Tags", alert: true },
];
/** A stat label's advance per character (uppercase, semibold, `tracking-wider`) in ems, and the ⚠ an alert tile adds; generous, so the estimate errs wide. */
const LABEL_EM_PER_CHAR = 0.75;
const ALERT_GLYPH_EM = 1.3;

/**
 * The narrowest `PlayerAvatar` gets at these sizes: the portrait, the gap and
 * the row of stat tiles. The name truncates and the score line never widens
 * it. Each tile is at least 2.4 stat-numbers wide, or its label plus its
 * padding and border.
 */
export function readoutWidth(r: ReadoutMetrics): number {
  const tiles = READOUT_TILE_LABELS.map(({ text, alert }) => {
    const label = r.label * (text.length * LABEL_EM_PER_CHAR + (alert ? ALERT_GLYPH_EM : 0));
    return Math.max(r.stat * 2.4, label + 4 * r.gap + 2);
  });
  const row = tiles.reduce((sum, tile) => sum + tile, 0) + (tiles.length - 1) * 1.5 * r.gap;
  return Math.ceil(r.portrait + 3 * r.gap + row);
}

/** How small width can make a readout, as a share of its design size. Below this (a phone) it overflows: under the top band's buttons, or into the hand. */
export const READOUT_MIN_SCALE = 0.55;

/** The largest scale, at most `preferred`, whose readout fits `room` px across, in steps of 0.01, stopping at `READOUT_MIN_SCALE`. */
export function fitReadoutScale(preferred: number, room: number): number {
  let scale = preferred;
  while (scale > READOUT_MIN_SCALE && readoutWidth(readoutMetrics(scale)) > room) {
    scale = Math.max(READOUT_MIN_SCALE, Math.round((scale - 0.01) * 100) / 100);
  }
  return scale;
}

/** `page.tsx`'s gutters: `px-3` at the table's side edges, `gap-3` between the pieces of a band, and the 24px `controlsReserve` adds to the controls column. */
const EDGE = 12;
const BAND_GAP = 12;
const CONTROLS_GUTTER = 24;

/** `TableMenu`: two `h-8 w-8` round buttons, `gap-2` apart. */
export const TABLE_MENU_WIDTH = 72;

/** `RunnerPiles` at `compact` size: two cards at 70% of `--pile-w`, `gap-2` apart, each column at least as wide as its 9px label ("Heap 12", "Stack"). */
export function compactPilesWidth(pileWidth: number): number {
  const card = Math.round(pileWidth * 0.7);
  return Math.max(card, 52) + 8 + Math.max(card, 36);
}

/** Room for the opponent's readout in the top band: the width less the edges and the cluster on the right. Always leaves room for the Runner's piles beside the menu, which only show when the Runner is the opponent. */
export function topBandReadoutRoom(width: number, pileWidth: number): number {
  return width - 2 * EDGE - BAND_GAP - compactPilesWidth(pileWidth) - BAND_GAP - TABLE_MENU_WIDTH;
}

/** A hand card is at most this share of the window's width. */
export const HAND_WIDTH_SHARE = 0.2;
/** The hand's slot between your readout and the controls keeps room for this many card widths: a 5-card hand at `HandFan`'s tightest overlap, 20% of a card each after the first. */
export const HAND_SLOT_MIN_CARDS = 1.8;

/** Room for your readout in the bottom band: the width less the left edge, the hand's slot and the controls column with its gutter. */
export function bottomBandReadoutRoom(width: number, controlsWidth: number, handCardWidth: number): number {
  return width - EDGE - BAND_GAP - HAND_SLOT_MIN_CARDS * handCardWidth - (controlsWidth + CONTROLS_GUTTER);
}

/**
 * Below this width (a phone held upright) the table is `compact`: your
 * readout, the turn controls and your hand each get a full-width row of their
 * own under the table, instead of sharing the bottom band with the controls
 * column at the right.
 */
export const COMPACT_MAX_WIDTH = 640;
/** Below this height (a phone on its side) the table keeps its usual layout but lets the hand cards and readouts shrink further, and the turn controls use smaller buttons. */
export const SHORT_MAX_HEIGHT = 500;
/** A compact hand card is this share of the window's width. */
const COMPACT_HAND_SHARE = 0.27;
/** The height a compact table allows for the turn controls' row, so a card's menu stops above them. */
const COMPACT_CONTROLS_ROW = 64;

/** Viewport-derived sizes for everything that isn't a battlefield card: the hand, readouts, piles, overlays. */
export interface TableMetrics {
  /** A phone held upright: see `COMPACT_MAX_WIDTH`. */
  compact: boolean;
  /** A short window (a phone on its side): see `SHORT_MAX_HEIGHT`. */
  short: boolean;
  /** A compact table's row for your readout (and your Runner piles), between the turn controls and the hand. 0 when not compact. */
  dockHeight: number;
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
  /** A card shown large mid-table: an accessed card (`RunResult`) or the AI's reveal (`AiReveal`). `RunTunnel` sizes its own gates. */
  stageCardWidth: number;
  /** The right-hand column holding the Runner's piles and the turn controls; on a compact table, the controls' full-width row. */
  controlsWidth: number;
  pileWidth: number;
  /** Card width for the opponent's hand peeking in from the top edge. */
  peekWidth: number;
  /** How far below the top edge a selected card's `ActionMenu` starts: clear of the top band on a compact table, where the menu spans the width. */
  menuTop: number;
  /** The tallest a selected card's `ActionMenu` can be: from `menuTop` down to just above a selected or hovered hand card. */
  menuMaxHeight: number;
}

/** `page.tsx`'s `.midline` row between the two halves. */
const MIDLINE_HEIGHT = 1;

export function tableMetrics(width: number, height: number): TableMetrics {
  // Before the first measurement lands, assume a small laptop rather than rendering with zeros.
  const w = width > 0 ? width : 1280;
  const h = height > 0 ? height : 800;
  if (w < COMPACT_MAX_WIDTH) return compactTableMetrics(w, h);
  const short = h < SHORT_MAX_HEIGHT;
  const handCardWidth = Math.round(clamp(Math.min(h * 0.19, w * HAND_WIDTH_SHARE), short ? 72 : 96, 240));
  const controlsWidth = Math.round(clamp(w * 0.13, 168, 232));
  const pileWidth = Math.round(clamp(h * 0.06, 40, 68));
  const scale = clamp(h / READOUT_DESIGN_HEIGHT, short ? READOUT_MIN_SCALE : 0.7, 1.3);
  const readout = readoutMetrics(fitReadoutScale(scale, bottomBandReadoutRoom(w, controlsWidth, handCardWidth)));
  // Every px of top band comes out of the two halves, and on a short window a
  // crowded Corp half would visibly shrink its cards. So the opponent's
  // readout gives some back: 80% of yours at 720px tall, the same from the
  // design height up.
  const opponentShrink = clamp(0.8 + (0.2 * (h - 720)) / (READOUT_DESIGN_HEIGHT - 720), 0.8, 1);
  const opponentReadout = readoutMetrics(fitReadoutScale(scale * opponentShrink, topBandReadoutRoom(w, pileWidth)));
  const handReach = handCardWidth * CARD_ASPECT * HAND_HOVER_SCALE + HAND_LIFT_GAP;
  // Your readout sits `mb-3` above the bottom edge, with a little air above it.
  const bottomBandHeight = Math.round(Math.max(handCardWidth * CARD_ASPECT * 0.6, readout.height + 16));
  // The opponent's sits under `pt-2`, with a little air below it.
  const topBandHeight = opponentReadout.height + 14;
  const halfHeight = Math.max(0, (h - topBandHeight - bottomBandHeight - MIDLINE_HEIGHT) / 2);
  return {
    compact: false,
    short,
    dockHeight: 0,
    handCardWidth,
    bottomBandHeight,
    topBandHeight,
    readout,
    opponentReadout,
    zoomWidth: Math.round(clamp(h * 0.3, 180, 300)),
    halfHeight,
    stageCardWidth: Math.round(clamp(h * 0.22, 96, 220)),
    controlsWidth,
    pileWidth,
    peekWidth: Math.round(clamp(h * 0.045, 30, 52)),
    menuTop: MENU_TOP,
    menuMaxHeight: Math.floor(h - handReach - MENU_HAND_GAP - MENU_TOP),
  };
}

/**
 * A phone held upright. Rows from the top: the opponent's readout (an
 * opponent Runner's piles move down into their half), the two halves, the turn controls, your readout with your Runner piles beside it
 * (the dock), and your hand, which fills the width and doesn't rise when a
 * card is selected (its menu shows it large). Readouts shrink to fit the
 * width and stop at `READOUT_MIN_SCALE`. A card shown large is at most most
 * of the width, with its key under it rather than beside it (`HoverZoom`).
 */
function compactTableMetrics(w: number, h: number): TableMetrics {
  const handCardWidth = Math.round(clamp(w * COMPACT_HAND_SHARE, 72, 140));
  const pileWidth = Math.round(clamp(h * 0.06, 40, 52));
  const scale = clamp(h / READOUT_DESIGN_HEIGHT, 0.55, 0.9);
  const readout = readoutMetrics(fitReadoutScale(scale, w - 2 * EDGE - BAND_GAP - compactPilesWidth(pileWidth)));
  // An opponent Runner's piles sit in their half of the table here (`page.tsx`), so the readout only shares the band with the menu.
  const opponentReadout = readoutMetrics(fitReadoutScale(scale * 0.9, w - 2 * EDGE - BAND_GAP - TABLE_MENU_WIDTH));
  const bottomBandHeight = Math.round(handCardWidth * CARD_ASPECT * 0.62);
  const dockHeight = readout.height + 8;
  const topBandHeight = opponentReadout.height + 14;
  const below = bottomBandHeight + dockHeight + COMPACT_CONTROLS_ROW;
  return {
    compact: true,
    short: h < SHORT_MAX_HEIGHT,
    dockHeight,
    handCardWidth,
    bottomBandHeight,
    topBandHeight,
    readout,
    opponentReadout,
    zoomWidth: Math.round(Math.min(clamp(h * 0.3, 160, 300), w * 0.62)),
    halfHeight: Math.max(0, (h - topBandHeight - below - MIDLINE_HEIGHT) / 2),
    stageCardWidth: Math.round(clamp(Math.min(h * 0.22, w * 0.36), 96, 220)),
    controlsWidth: w - 2 * EDGE,
    pileWidth,
    peekWidth: Math.round(clamp(h * 0.04, 26, 40)),
    menuTop: topBandHeight,
    menuMaxHeight: Math.floor(h - below - MENU_HAND_GAP - topBandHeight),
  };
}

/** The CSS custom properties `CardView`'s size classes (and a few overlays) read. The readouts carry their own, from `readoutCssVars`. */
export function tableCssVars(m: TableMetrics): Record<`--${string}`, string> {
  return {
    "--hand-card-w": `${m.handCardWidth}px`,
    "--top-band": `${m.topBandHeight}px`,
    "--hand-visible": `${m.bottomBandHeight}px`,
    // Everything under the table that stays put: what a prompt bar or a run's toasts sit above.
    "--bottom-reserve": `${m.bottomBandHeight + m.dockHeight}px`,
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
  return largestFitting(
    (w) => {
      const size = measure(w);
      return size.width <= box.width && size.height <= box.height;
    },
    min,
    max
  );
}

/**
 * Whether `measure`'s content is wider than `box` even with the smallest
 * cards, so the row can't fit by shrinking and scrolls sideways inside itself
 * instead (`FittedRow` in Board.tsx). False until the box is measured.
 */
export function overflowsAtMin(measure: (cardWidth: number) => Size, box: Size, min: number): boolean {
  return box.width > 0 && measure(min).width > box.width;
}

/**
 * Whether `measure`'s content is taller than `box` even with the smallest
 * cards: a short window (a phone on its side) with ice stacked on a server.
 * The row then scrolls down inside its half rather than spilling over the
 * other half (`FittedRow`). False until the box is measured.
 */
export function tallerAtMin(measure: (cardWidth: number) => Size, box: Size, min: number): boolean {
  return box.height > 0 && measure(min).height > box.height;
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
