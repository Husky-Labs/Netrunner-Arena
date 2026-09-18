import type { Action, InstanceId, PlayerView } from "@netrunner/engine";
import { describe, expect, it } from "vitest";
import { tableModes } from "./tableModes";

const CARD = "c-card" as InstanceId;
const credit: Action = { type: "click-credit" };
const install: Action = { type: "click-install", cardId: CARD };

function view(partial: Partial<PlayerView> = {}): PlayerView {
  return { viewer: "runner", run: null, pendingPrompt: null, ...partial } as unknown as PlayerView;
}
const prompt = (kind: string, player: "corp" | "runner" = "runner") =>
  ({ player, kind, options: [], min: 1, max: 1, source: null }) as unknown as PlayerView["pendingPrompt"];
const run = { attackedServer: "hq" } as unknown as PlayerView["run"];
const base = { humanSide: "runner" as const, humanDecides: true, gameOver: false, selectedCardId: null, actions: [credit, install] };

describe("tableModes", () => {
  it("offers the basic actions, End Turn and a selected card's menu between runs and prompts", () => {
    const modes = tableModes({ ...base, view: view(), selectedCardId: CARD });
    expect(modes).toMatchObject({ showPrompt: false, showEncounter: false, sceneOpen: false, menuOpen: true, canEndTurn: true });
    expect(modes.basicActions).toEqual([credit]);
  });

  it("puts the human's own prompt in charge: no menus, basic actions or End Turn", () => {
    const modes = tableModes({ ...base, view: view({ pendingPrompt: prompt("discard-to-hand-size") }), selectedCardId: CARD });
    expect(modes).toMatchObject({ showPrompt: true, showAccessPanel: false, menuOpen: false, basicActions: [], canEndTurn: false });
    expect(tableModes({ ...base, view: view({ pendingPrompt: prompt("access-trash-decision") }) }).showAccessPanel).toBe(true);
  });

  it("ignores the opponent's prompt", () => {
    expect(tableModes({ ...base, view: view({ pendingPrompt: prompt("effect-choice", "corp") }) }).showPrompt).toBe(false);
  });

  it("keeps the run scene up while the AI decides, with its controls only on the human's decision", () => {
    expect(tableModes({ ...base, view: view({ run }), humanDecides: false })).toMatchObject({ sceneOpen: true, showEncounter: false });
    expect(tableModes({ ...base, view: view({ run }), selectedCardId: CARD })).toMatchObject({
      sceneOpen: true,
      showEncounter: true,
      menuOpen: false,
      canEndTurn: false,
    });
  });

  it("shows none of it once the game is over", () => {
    expect(tableModes({ ...base, view: view({ run, pendingPrompt: prompt("effect-choice") }), gameOver: true })).toMatchObject({
      showPrompt: false,
      showEncounter: false,
      sceneOpen: false,
    });
  });
});
