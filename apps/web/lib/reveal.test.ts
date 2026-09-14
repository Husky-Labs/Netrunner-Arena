import { newGame, view } from "@netrunner/engine";
import { describe, expect, it } from "vitest";
import { defaultGameSetup } from "./deck";
import { revealedView } from "./reveal";

describe("revealedView", () => {
  const start = newGame(defaultGameSetup(1));

  it("shows the Corp's HQ to the Runner once the game is over", () => {
    const over = { ...start, winner: "runner" as const };
    expect(over.corp.hq.length).toBeGreaterThan(0);
    const hidden = view(over, "runner");
    const revealed = revealedView(over, "runner");
    // The view names HQ's cards by place ("hq-0"), in HQ's order.
    over.corp.hq.forEach((id, index) => {
      const slot = hidden.corp.hq[index]!;
      expect(hidden.cards[slot]!.code).toBeNull();
      expect(revealed.cards[slot]!.code).toBe(over.cards[id]!.code);
    });
  });

  it("shows the Runner's grip to the Corp once the game is over", () => {
    const over = { ...start, winner: "corp" as const };
    expect(over.runner.grip.length).toBeGreaterThan(0);
    const revealed = revealedView(over, "corp");
    over.runner.grip.forEach((id, index) => {
      expect(revealed.cards[revealed.runner.grip[index]!]!.code).toBe(over.cards[id]!.code);
    });
  });

  it("hides what view() hides while the game is still going", () => {
    expect(start.winner).toBeNull();
    expect(revealedView(start, "runner")).toEqual(view(start, "runner"));
  });
});
