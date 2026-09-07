/**
 * Web Worker entry point (spec §9.1: "runs in a Web Worker"). Thin
 * message-passing glue around `chooseGameAction` — all the actual decision
 * logic lives in bot.ts/policy/*.ts and is unit-testable on its own without
 * a worker or DOM environment; this file only exists to be loaded with
 * `new Worker(new URL("./worker.js", import.meta.url))` from the web app
 * (M7). Not exercised by this package's own test suite for that reason.
 */
import type { Action, GameState, RngState, Side } from "@netrunner/engine";
import { chooseGameAction } from "./index.js";
import type { Difficulty } from "./types.js";

export interface ChooseActionRequest {
  id: number;
  state: GameState;
  side: Side;
  actions: Action[];
  difficulty: Difficulty;
  botRng: RngState;
}

export interface ChooseActionResponse {
  id: number;
  action: Action;
  botRng: RngState;
}

declare const self: {
  onmessage: ((event: { data: ChooseActionRequest }) => void) | null;
  postMessage: (message: ChooseActionResponse) => void;
};

if (typeof self !== "undefined" && "onmessage" in self) {
  self.onmessage = (event) => {
    const { id, state, side, actions, difficulty, botRng } = event.data;
    const result = chooseGameAction(state, side, actions, difficulty, botRng);
    self.postMessage({ id, action: result.action, botRng: result.botRng });
  };
}
