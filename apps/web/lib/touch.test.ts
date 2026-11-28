import type { MouseEvent, PointerEvent } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { joinHandlers, LONG_PRESS_MS, touchPress } from "./touch";

/** Just enough of a React pointer event for `touchPress`. */
function pointer(pointerType: string, x = 0, y = 0): PointerEvent {
  return { pointerType, clientX: x, clientY: y, nativeEvent: {} } as unknown as PointerEvent;
}

describe("touchPress", () => {
  let clickListeners: ((event: Event) => void)[];

  beforeEach(() => {
    vi.useFakeTimers();
    clickListeners = [];
    vi.stubGlobal("window", {
      setTimeout,
      clearTimeout,
      addEventListener: (type: string, listener: (event: Event) => void) => type === "click" && clickListeners.push(listener),
      removeEventListener: (type: string, listener: (event: Event) => void) => {
        if (type === "click") clickListeners = clickListeners.filter((l) => l !== listener);
      },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("calls onLongPress once a touch is held, and swallows the click after it", () => {
    const onLongPress = vi.fn();
    const onTap = vi.fn();
    const handlers = touchPress(onLongPress, onTap);
    handlers.onPointerDown(pointer("touch"));
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(onLongPress).toHaveBeenCalledOnce();
    handlers.onPointerUp(pointer("touch"));
    expect(onTap).not.toHaveBeenCalled();
    expect(clickListeners).toHaveLength(1);
  });

  it("calls onTap for a short touch, and lets its click through", () => {
    const onLongPress = vi.fn();
    const onTap = vi.fn();
    const handlers = touchPress(onLongPress, onTap);
    handlers.onPointerDown(pointer("touch"));
    vi.advanceTimersByTime(LONG_PRESS_MS / 2);
    handlers.onPointerUp(pointer("touch"));
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(onTap).toHaveBeenCalledOnce();
    expect(onLongPress).not.toHaveBeenCalled();
    expect(clickListeners).toHaveLength(0);
  });

  it("gives up when the finger moves, since that's a scroll", () => {
    const onLongPress = vi.fn();
    const handlers = touchPress(onLongPress);
    handlers.onPointerDown(pointer("touch", 0, 0));
    handlers.onPointerMove(pointer("touch", 0, 40));
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(onLongPress).not.toHaveBeenCalled();
  });

  it("leaves the mouse alone", () => {
    const onLongPress = vi.fn();
    const onTap = vi.fn();
    const handlers = touchPress(onLongPress, onTap);
    handlers.onPointerDown(pointer("mouse"));
    vi.advanceTimersByTime(LONG_PRESS_MS);
    handlers.onPointerUp(pointer("mouse"));
    expect(onLongPress).not.toHaveBeenCalled();
    expect(onTap).not.toHaveBeenCalled();
  });

  it("lets the innermost element take a touch", () => {
    const inner = vi.fn();
    const outer = vi.fn();
    const event = pointer("touch");
    touchPress(inner).onPointerDown(event);
    touchPress(outer).onPointerDown(event);
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(inner).toHaveBeenCalledOnce();
    expect(outer).not.toHaveBeenCalled();
  });

  it("stops Android's context menu during a press", () => {
    const handlers = touchPress(() => {});
    const preventDefault = vi.fn();
    handlers.onPointerDown(pointer("touch"));
    handlers.onContextMenu({ preventDefault } as unknown as MouseEvent);
    expect(preventDefault).toHaveBeenCalled();
  });
});

describe("joinHandlers", () => {
  it("runs both of a handler two sets share, the first set's first, and keeps the rest", () => {
    const calls: string[] = [];
    const joined = joinHandlers({ onFocus: () => calls.push("a"), id: "x" }, { onFocus: () => calls.push("b"), onBlur: () => calls.push("blur") });
    joined.onFocus();
    joined.onBlur();
    expect(calls).toEqual(["a", "b", "blur"]);
    expect(joined.id).toBe("x");
  });
});
