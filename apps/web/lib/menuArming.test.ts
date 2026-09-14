import { describe, expect, it } from "vitest";
import { MENU_ARMING_MS, armMenu, isStrayMenuClick } from "./menuArming";

const OPENED = 1000;

describe("isStrayMenuClick", () => {
  it("ignores the second click of the double-click that opened the menu", () => {
    expect(isStrayMenuClick(armMenu(OPENED), 2, OPENED + 150)).toBe(true);
  });

  it("ignores any pointer click before the delay, even one counted as a single click", () => {
    expect(isStrayMenuClick(armMenu(OPENED), 1, OPENED + MENU_ARMING_MS - 1)).toBe(true);
  });

  it("acts on a keyboard activation at once", () => {
    expect(isStrayMenuClick(armMenu(OPENED), 0, OPENED)).toBe(false);
  });

  it("acts on a single click once the delay has passed", () => {
    expect(isStrayMenuClick(armMenu(OPENED), 1, OPENED + MENU_ARMING_MS)).toBe(false);
  });

  it("ignores a slow double-click's second click after the delay, but only that one", () => {
    const arming = armMenu(OPENED);
    expect(isStrayMenuClick(arming, 2, OPENED + 700)).toBe(true);
    expect(isStrayMenuClick(arming, 3, OPENED + 900)).toBe(false);
  });

  it("acts on a quick repeat click once the menu has had a click", () => {
    const arming = armMenu(OPENED);
    expect(isStrayMenuClick(arming, 1, OPENED + 600)).toBe(false);
    expect(isStrayMenuClick(arming, 2, OPENED + 750)).toBe(false);
  });

  it("starts over when the menu opens again", () => {
    const arming = armMenu(OPENED);
    isStrayMenuClick(arming, 1, OPENED + 600);
    expect(isStrayMenuClick(armMenu(OPENED + 2000), 2, OPENED + 2100)).toBe(true);
  });
});
