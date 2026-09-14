import { newGame, view } from "@netrunner/engine";
import { describe, expect, it } from "vitest";
import { defaultGameSetup } from "./deck";
import { revealedView } from "./reveal";

describe("revealedView", () => {
  const start = newGame(defaultGameSetup(1));

  it("shows the Corp's HQ to the Runner once the game is over", () => {
    const over = { ...start, winner: "runner" as const };
    expect(over.corp.hq.length).toBeGreaterThan(0);
    for (const id of over.corp.hq) {
      expect(view(over, "runner").cards[id]!.code).toBeNull();
      expect(revealedView(over, "runner").cards[id]!.code).toBe(over.cards[id]!.code);
    }
  });

  it("shows the Runner's grip to the Corp once the game is over", () => {
    const over = { ...start, winner: "corp" as const };
    expect(over.runner.grip.length).toBeGreaterThan(0);
    for (const id of over.runner.grip) {
      expect(revealedView(over, "corp").cards[id]!.code).toBe(over.cards[id]!.code);
    }
  });

  it("hides what view() hides while the game is still going", () => {
    expect(start.winner).toBeNull();
    expect(revealedView(start, "runner")).toEqual(view(start, "runner"));
  });
});
