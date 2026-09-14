import { describe, expect, it } from "vitest";
import {
  CARD_ASPECT,
  HAND_HOVER_SCALE,
  HAND_LIFT_GAP,
  RIG_LAYOUT,
  SERVER_LAYOUT,
  STAGE_CHROME_HEIGHT,
  STAGE_LAYOUT,
  fitCardWidth,
  largestFitting,
  readoutMetrics,
  rigSize,
  serverRowSize,
  tableMetrics,
  BOARD_CARD_MIN,
  HAND_SLOT_MIN_CARDS,
  HAND_WIDTH_SHARE,
  READOUT_MIN_SCALE,
  TABLE_MENU_WIDTH,
  bottomBandReadoutRoom,
  compactPilesWidth,
  fitReadoutScale,
  overflowsAtMin,
  readoutWidth,
  topBandReadoutRoom,
} from "./tableLayout";

describe("largestFitting", () => {
  it("returns max when everything fits", () => {
    expect(largestFitting(() => true, 40, 150)).toBe(150);
  });

  it("returns min when nothing fits", () => {
    expect(largestFitting(() => false, 40, 150)).toBe(40);
  });

  it("finds the threshold of a monotone predicate", () => {
    const width = largestFitting((w) => w <= 97.3, 40, 150);
    expect(width).toBeGreaterThanOrEqual(96);
    expect(width).toBeLessThanOrEqual(97.3);
  });
});

describe("serverRowSize", () => {
  const { padding, innerGap, labelHeight, runButtonHeight, columnGap } = SERVER_LAYOUT;

  it("measures a central server with only its pile", () => {
    const size = serverRowSize([{ uprightCount: 1, iceCount: 0 }], 100, true);
    expect(size.width).toBeCloseTo(100 * CARD_ASPECT + 2 * padding);
    expect(size.height).toBeCloseTo(labelHeight + 100 * CARD_ASPECT + runButtonHeight + 2 * innerGap + 2 * padding);
  });

  it("adds one card-width of height per sideways ice", () => {
    const bare = serverRowSize([{ uprightCount: 1, iceCount: 0 }], 100, false);
    const iced = serverRowSize([{ uprightCount: 1, iceCount: 2 }], 100, false);
    expect(iced.height - bare.height).toBeCloseTo(2 * (100 + innerGap));
  });

  it("widens a column whose root cards sit side by side", () => {
    const size = serverRowSize([{ uprightCount: 3, iceCount: 0 }], 100, false);
    expect(size.width).toBeCloseTo(3 * 100 + 2 * innerGap + 2 * padding);
  });

  it("sums columns with gaps between them", () => {
    const one = serverRowSize([{ uprightCount: 1, iceCount: 0 }], 80, false);
    const three = serverRowSize(Array(3).fill({ uprightCount: 1, iceCount: 0 }), 80, false);
    expect(three.width).toBeCloseTo(3 * one.width + 2 * columnGap);
  });
});

describe("fitCardWidth", () => {
  const box = { width: 1200, height: 400 };

  it("shrinks cards as ice piles up, and the result still fits", () => {
    const few = fitCardWidth((w) => serverRowSize([{ uprightCount: 1, iceCount: 1 }], w, true), box, 40, 150);
    const many = fitCardWidth((w) => serverRowSize([{ uprightCount: 1, iceCount: 4 }], w, true), box, 40, 150);
    expect(many).toBeLessThan(few);
    expect(serverRowSize([{ uprightCount: 1, iceCount: 4 }], many, true).height).toBeLessThanOrEqual(box.height);
  });

  it("returns min before the box has been measured", () => {
    expect(fitCardWidth(() => ({ width: 0, height: 0 }), { width: 0, height: 0 }, 40, 150)).toBe(40);
  });
});

describe("rigSize", () => {
  it("takes no space when the rig is empty", () => {
    expect(rigSize({ programs: 0, hardware: 0, resources: 0 }, 100)).toEqual({ width: 0, height: 0 });
  });

  it("skips empty groups when spacing the row", () => {
    const size = rigSize({ programs: 0, hardware: 1, resources: 1 }, 100);
    expect(size.width).toBe(200 + RIG_LAYOUT.groupGap);
    expect(size.height).toBeCloseTo(RIG_LAYOUT.captionHeight + 100 * CARD_ASPECT);
  });

  it("keeps every group on the same row", () => {
    const { cardGap, groupGap, captionHeight } = RIG_LAYOUT;
    const size = rigSize({ programs: 2, hardware: 1, resources: 3 }, 100);
    expect(size.width).toBeCloseTo(200 + cardGap + 100 + 300 + 2 * cardGap + 2 * groupGap);
    expect(size.height).toBeCloseTo(captionHeight + 100 * CARD_ASPECT);
  });
});

describe("readoutMetrics", () => {
  it("has the design's sizes at scale 1", () => {
    const r = readoutMetrics(1);
    expect([r.portrait, r.credits, r.stat, r.label]).toEqual([120, 26, 22, 11]);
  });

  it("is tall enough for the portrait and the credit badge hanging below it", () => {
    for (const scale of [0.5, 1, 1.3]) {
      const r = readoutMetrics(scale);
      expect(r.height).toBeGreaterThanOrEqual(r.portrait + r.badgeOverhang);
    }
  });

  it("keeps small text legible when scaled down", () => {
    const r = readoutMetrics(0.5);
    expect(r.label).toBeGreaterThanOrEqual(10);
    expect(r.subtitle).toBeGreaterThanOrEqual(11);
    // The column of name, tiles and score line then outgrows the portrait, and the height follows it.
    expect(r.height).toBeGreaterThan(r.portrait + r.badgeOverhang);
  });
});

describe("narrow windows", () => {
  // A 1024 laptop, half of a 1920 screen (roughly), a portrait tablet, a phone.
  const NARROW = [[1024, 768], [900, 900], [768, 1024]] as const;
  const PHONE = [400, 844] as const;

  it("estimates a readout no wider than its design's maximum", () => {
    const r = readoutMetrics(1);
    expect(readoutWidth(r)).toBeLessThanOrEqual(r.maxWidth);
    expect(readoutWidth(readoutMetrics(0.6))).toBeLessThan(readoutWidth(r));
  });

  it("picks the largest readout scale that fits, and stops at the minimum", () => {
    expect(fitReadoutScale(1, 10_000)).toBe(1);
    const scale = fitReadoutScale(1, 350);
    expect(readoutWidth(readoutMetrics(scale))).toBeLessThanOrEqual(350);
    expect(readoutWidth(readoutMetrics(scale + 0.01))).toBeGreaterThan(350);
    expect(fitReadoutScale(1, 0)).toBe(READOUT_MIN_SCALE);
  });

  it("changes nothing on a 1024px-wide laptop", () => {
    for (const h of [720, 768, 900]) {
      const laptop = tableMetrics(1024, h);
      const wide = tableMetrics(2560, h);
      expect(laptop.readout, `1024×${h}`).toEqual(wide.readout);
      expect(laptop.opponentReadout, `1024×${h}`).toEqual(wide.opponentReadout);
      expect(laptop.handCardWidth, `1024×${h}`).toBe(wide.handCardWidth);
    }
  });

  it("keeps the opponent's readout clear of the piles, History and ⚙ down to 768px wide", () => {
    for (const [w, h] of NARROW) {
      const m = tableMetrics(w, h);
      // px-3 either side, gap-3 before the cluster and inside it.
      const menuLeft = w - 12 - TABLE_MENU_WIDTH;
      const readoutRight = 12 + readoutWidth(m.opponentReadout);
      expect(readoutRight + 12 + compactPilesWidth(m.pileWidth) + 12, `${w}×${h}`).toBeLessThanOrEqual(menuLeft);
      expect(readoutWidth(m.opponentReadout)).toBeLessThanOrEqual(topBandReadoutRoom(w, m.pileWidth));
    }
  });

  it("leaves the hand room for five cards between your readout and the controls down to 768px wide", () => {
    for (const [w, h] of NARROW) {
      const m = tableMetrics(w, h);
      const handSlot = w - 12 - readoutWidth(m.readout) - 12 - (m.controlsWidth + 24);
      expect(handSlot, `${w}×${h}`).toBeGreaterThanOrEqual(HAND_SLOT_MIN_CARDS * m.handCardWidth);
      expect(readoutWidth(m.readout)).toBeLessThanOrEqual(bottomBandReadoutRoom(w, m.controlsWidth, m.handCardWidth));
    }
  });

  it("caps a hand card at a fifth of the width, above its minimum", () => {
    expect(tableMetrics(768, 1024).handCardWidth).toBe(Math.round(768 * HAND_WIDTH_SHARE));
    expect(tableMetrics(...PHONE).handCardWidth).toBe(96);
  });

  it("shrinks readouts no further than the minimum scale on a phone", () => {
    const m = tableMetrics(...PHONE);
    expect(m.readout).toEqual(readoutMetrics(READOUT_MIN_SCALE));
    expect(m.opponentReadout).toEqual(readoutMetrics(READOUT_MIN_SCALE));
    expect(m.topBandHeight).toBeGreaterThan(m.opponentReadout.height);
    expect(m.bottomBandHeight).toBeGreaterThan(m.readout.height);
  });

  // Six servers, as in the playtest that found this: three remotes with a root card and ice, then HQ, R&D and Archives.
  const sixServers = [
    { uprightCount: 1, iceCount: 1 },
    { uprightCount: 1, iceCount: 2 },
    { uprightCount: 1, iceCount: 0 },
    { uprightCount: 1, iceCount: 2 },
    { uprightCount: 1, iceCount: 1 },
    { uprightCount: 1, iceCount: 0 },
  ];
  const servers = (cardWidth: number) => serverRowSize(sixServers, cardWidth, true);
  // The Corp's half at the top has `px-3`; during a run the row also pads left by the stage, `min(50%, 600px) + 1.5rem`.
  const halfBox = (w: number) => ({ width: w - 24, height: 300 });
  const besideStage = (w: number) => ({ width: w - 24 - (Math.min((w - 24) / 2, 600) + 24), height: 300 });

  it("fits six servers without scrolling down to 768px wide, and scrolls them on a phone", () => {
    for (const [w] of NARROW) {
      expect(overflowsAtMin(servers, halfBox(w), BOARD_CARD_MIN), `${w}`).toBe(false);
      expect(fitCardWidth(servers, halfBox(w), BOARD_CARD_MIN, 200)).toBeGreaterThan(BOARD_CARD_MIN);
    }
    expect(overflowsAtMin(servers, halfBox(PHONE[0]), BOARD_CARD_MIN)).toBe(true);
  });

  it("scrolls six servers beside the run stage below 1024px wide", () => {
    expect(overflowsAtMin(servers, besideStage(1024), BOARD_CARD_MIN)).toBe(false);
    expect(overflowsAtMin(servers, besideStage(900), BOARD_CARD_MIN)).toBe(true);
    expect(overflowsAtMin(servers, besideStage(768), BOARD_CARD_MIN)).toBe(true);
  });

  it("scrolls a Runner's rig on a phone, beside the controls column", () => {
    const m = tableMetrics(...PHONE);
    const ownHalf = { width: PHONE[0] - 12 - (m.controlsWidth + 24), height: 200 };
    const rig = (cardWidth: number) => rigSize({ programs: 2, hardware: 1, resources: 2 }, cardWidth);
    expect(overflowsAtMin(rig, ownHalf, BOARD_CARD_MIN)).toBe(true);
    expect(overflowsAtMin(rig, { width: 768 - 12 - (tableMetrics(768, 1024).controlsWidth + 24), height: 200 }, BOARD_CARD_MIN)).toBe(false);
  });

  it("never scrolls before the row is measured", () => {
    expect(overflowsAtMin(servers, { width: 0, height: 0 }, BOARD_CARD_MIN)).toBe(false);
  });
});

describe("tableMetrics", () => {
  it("scales with the screen but stays within bounds", () => {
    const laptop = tableMetrics(1280, 720);
    const desktop = tableMetrics(2560, 1440);
    expect(laptop.handCardWidth).toBeLessThan(desktop.handCardWidth);
    expect(desktop.handCardWidth).toBeLessThanOrEqual(240);
    expect(laptop.readout.portrait).toBeLessThan(desktop.readout.portrait);
  });

  it("makes both bands tall enough for their readouts", () => {
    for (const [w, h] of [[1280, 720], [1672, 941], [2560, 1440]] as const) {
      const m = tableMetrics(w, h);
      expect(m.topBandHeight).toBeGreaterThan(m.opponentReadout.height);
      expect(m.bottomBandHeight).toBeGreaterThan(m.readout.height);
    }
  });

  it("fits your readout in the band the hand already needs at 1672×941", () => {
    const m = tableMetrics(1672, 941);
    expect(m.readout.portrait).toBe(120);
    expect(m.bottomBandHeight).toBe(Math.round(m.handCardWidth * CARD_ASPECT * 0.6));
  });

  it("shrinks the opponent's readout only on short windows", () => {
    const laptop = tableMetrics(1280, 720);
    expect(laptop.opponentReadout.height).toBeLessThan(laptop.readout.height);
    const desktop = tableMetrics(1672, 941);
    expect(desktop.opponentReadout).toEqual(desktop.readout);
  });

  it("lets the card menu grow with the screen but stop just above the highest a hand card rises", () => {
    const menuTop = 40;
    let previous = 0;
    for (const height of [480, 520, 768, 1080, 1440]) {
      const m = tableMetrics(1280, height);
      const hoveredHandTop = height - (m.handCardWidth * CARD_ASPECT * HAND_HOVER_SCALE + HAND_LIFT_GAP);
      const menuBottom = menuTop + m.menuMaxHeight;
      expect(menuBottom).toBeLessThan(hoveredHandTop);
      expect(hoveredHandTop - menuBottom).toBeLessThanOrEqual(17);
      expect(m.menuMaxHeight).toBeGreaterThan(previous);
      previous = m.menuMaxHeight;
    }
  });

  it("falls back to laptop-sized defaults before the first measurement", () => {
    expect(tableMetrics(0, 0)).toEqual(tableMetrics(1280, 800));
  });
});

describe("encounter stage", () => {
  const COMMON_SIZES = [[1280, 720], [1366, 768], [1440, 900], [1920, 1080]] as const;
  const { inset, bandGap } = STAGE_LAYOUT;
  // Measured in the browser: Ansel 1.0's three subroutines and a breaker with a
  // Break button for each take 292px beside the ice. Two more breakers for
  // other kinds of ice add a one-line row each (26px, plus the 6px gap).
  const THREE_SUB_ICE_WITH_THREE_BREAKERS = 292 + 2 * (26 + 6);

  it("grows tall enough for a 3-subroutine ice and its break buttons at common window sizes", () => {
    for (const [w, h] of COMMON_SIZES) {
      const m = tableMetrics(w, h);
      expect(m.stageMaxHeight - STAGE_CHROME_HEIGHT, `${w}×${h}`).toBeGreaterThanOrEqual(THREE_SUB_ICE_WITH_THREE_BREAKERS);
    }
  });

  it("stops above the bottom band, so your readout and hand stay clear", () => {
    for (const [w, h] of [...COMMON_SIZES, [2560, 1440]] as const) {
      const m = tableMetrics(w, h);
      const stageBottom = m.topBandHeight + inset + m.stageMaxHeight;
      expect(stageBottom, `${w}×${h}`).toBeLessThanOrEqual(h - m.bottomBandHeight - bandGap);
    }
  });

  it("sizes the ice card so the stage at rest, filling the opponent's half, holds it", () => {
    for (const [w, h] of COMMON_SIZES) {
      const m = tableMetrics(w, h);
      const restBody = m.halfHeight - 2 * inset - STAGE_CHROME_HEIGHT;
      expect(m.stageCardWidth * CARD_ASPECT, `${w}×${h}`).toBeLessThanOrEqual(restBody + 1);
    }
    expect(tableMetrics(2560, 1440).stageCardWidth).toBe(220);
  });

  it("can always grow past its resting height, and fit the ice card, down to a 480px-tall window", () => {
    for (const h of [480, 500, 600, 720, 1080, 1440]) {
      const m = tableMetrics(1280, h);
      expect(m.stageMaxHeight).toBeGreaterThanOrEqual(Math.floor(m.halfHeight - 2 * inset));
      expect(m.stageMaxHeight - STAGE_CHROME_HEIGHT).toBeGreaterThanOrEqual(m.stageCardWidth * CARD_ASPECT);
    }
  });
});
