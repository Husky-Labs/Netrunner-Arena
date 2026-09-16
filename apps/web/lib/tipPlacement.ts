/**
 * Where a tooltip (`useTip`) goes: beside its element on the `placement`
 * side, flipped to the opposite side if there's no room, and kept inside the
 * window.
 *
 * `avoid` is the card shown large (`HoverZoom`), when there is one. Hovering
 * a card that has a tip of its own (a pile's top card, a scored agenda)
 * opens both, and the tip is drawn above the zoom, so beside the element it
 * could cover the card's key (#129). Then it takes the first side, of its own,
 * the opposite one and the two across, that fits and stays clear of the
 * zoom, or isn't shown at all: the zoom is what the player is reading.
 */
export type TipPlacement = "top" | "bottom" | "left" | "right";

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export const TIP_GAP_PX = 6;
export const TIP_EDGE_PX = 8;

const OPPOSITE: Record<TipPlacement, TipPlacement> = { top: "bottom", bottom: "top", left: "right", right: "left" };
const ACROSS: Record<TipPlacement, [TipPlacement, TipPlacement]> = {
  top: ["left", "right"],
  bottom: ["left", "right"],
  left: ["top", "bottom"],
  right: ["top", "bottom"],
};

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(min, value), max);

const overlaps = (a: Rect, b: Rect) => a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height;

export function placeTip(
  anchor: Rect,
  tip: { width: number; height: number },
  viewport: { width: number; height: number },
  placement: TipPlacement,
  avoid: Rect | null = null
): { left: number; top: number } | null {
  const at = (side: TipPlacement) => {
    const vertical = side === "top" || side === "bottom";
    const left = vertical
      ? anchor.left + anchor.width / 2 - tip.width / 2
      : side === "left"
        ? anchor.left - TIP_GAP_PX - tip.width
        : anchor.left + anchor.width + TIP_GAP_PX;
    const top = !vertical
      ? anchor.top + anchor.height / 2 - tip.height / 2
      : side === "top"
        ? anchor.top - TIP_GAP_PX - tip.height
        : anchor.top + anchor.height + TIP_GAP_PX;
    const fits =
      side === "top"
        ? top >= TIP_EDGE_PX
        : side === "bottom"
          ? top + tip.height <= viewport.height - TIP_EDGE_PX
          : side === "left"
            ? left >= TIP_EDGE_PX
            : left + tip.width <= viewport.width - TIP_EDGE_PX;
    const position = {
      left: clamp(left, TIP_EDGE_PX, viewport.width - TIP_EDGE_PX - tip.width),
      top: clamp(top, TIP_EDGE_PX, viewport.height - TIP_EDGE_PX - tip.height),
    };
    return { fits, position };
  };

  if (!avoid) {
    const own = at(placement);
    const opposite = at(OPPOSITE[placement]);
    return (own.fits || !opposite.fits ? own : opposite).position;
  }
  for (const side of [placement, OPPOSITE[placement], ...ACROSS[placement]]) {
    const { fits, position } = at(side);
    if (fits && !overlaps({ ...position, width: tip.width, height: tip.height }, avoid)) return position;
  }
  return null;
}
