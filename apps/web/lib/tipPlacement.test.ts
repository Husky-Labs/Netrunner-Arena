import { describe, expect, it } from "vitest";
import { placeTip, TIP_EDGE_PX, TIP_GAP_PX } from "./tipPlacement";

const viewport = { width: 1000, height: 800 };
const tip = { width: 200, height: 60 };
const anchor = { left: 600, top: 100, width: 80, height: 120 };

describe("placeTip", () => {
  it("goes on its own side, centered on the element", () => {
    expect(placeTip(anchor, tip, viewport, "left")).toEqual({ left: 600 - TIP_GAP_PX - 200, top: 130 });
    expect(placeTip(anchor, tip, viewport, "bottom")).toEqual({ left: 540, top: 220 + TIP_GAP_PX });
  });

  it("flips when its side has no room, and stays inside the window", () => {
    const nearTop = { left: 20, top: 10, width: 80, height: 40 };
    expect(placeTip(nearTop, tip, viewport, "top")).toEqual({ left: TIP_EDGE_PX, top: 50 + TIP_GAP_PX });
  });

  // #129: hovering Archives' top card opened the pile's tip to its left, over
  // the key beside the zoomed card.
  it("keeps clear of the card shown large, taking another side", () => {
    const zoom = { left: 150, top: 60, width: 440, height: 500 };
    expect(placeTip(anchor, tip, viewport, "left", zoom)).toEqual({ left: 680 + TIP_GAP_PX, top: 130 });
  });

  it("tries the sides across when the opposite one is covered too", () => {
    const zoom = { left: 300, top: 120, width: 700, height: 80 };
    expect(placeTip(anchor, tip, viewport, "left", zoom)).toEqual({ left: 540, top: 100 - TIP_GAP_PX - 60 });
  });

  it("isn't shown when every side is covered", () => {
    expect(placeTip(anchor, tip, viewport, "left", { left: 0, top: 0, width: 1000, height: 800 })).toBeNull();
  });

  // What `useTip` passes: `DOMRect`s, whose fields are getters that spreading doesn't copy.
  it("reads measured rects, not just plain objects", () => {
    const rect = (r: { left: number; top: number; width: number; height: number }) =>
      Object.create({
        get left() {
          return r.left;
        },
        get top() {
          return r.top;
        },
        get width() {
          return r.width;
        },
        get height() {
          return r.height;
        },
      });
    const zoom = { left: 150, top: 60, width: 440, height: 500 };
    expect(placeTip(rect(anchor), rect({ left: 0, top: 0, ...tip }), viewport, "left", rect(zoom))).toEqual({ left: 680 + TIP_GAP_PX, top: 130 });
  });
});
