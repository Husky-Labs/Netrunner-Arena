import { GAME_STATE_VERSION, type GameState } from "./game.js";

/** Stable, versioned serialization (spec §3.4). Plain JSON — GameState holds no functions/Maps/Sets. */
export function serialize(state: GameState): string {
  return JSON.stringify(state);
}

export function deserialize(payload: string): GameState {
  const state = JSON.parse(payload) as GameState;
  if (state.version !== GAME_STATE_VERSION) {
    throw new Error(
      `Cannot deserialize GameState version ${state.version}: engine is at version ${GAME_STATE_VERSION}`
    );
  }
  return state;
}
