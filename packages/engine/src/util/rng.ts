/**
 * Deterministic seeded PRNG (mulberry32), stored as a plain number inside
 * GameState (spec §3.4: "All randomness comes from a seeded PRNG stored *in*
 * GameState... not Math.random"). Every function here is pure: same input
 * state always produces the same {value, state} pair.
 */
export type RngState = number;

export function seedRng(seed: number): RngState {
  return seed >>> 0;
}

export interface RandomDraw {
  value: number; // in [0, 1)
  state: RngState;
}

export function nextRandom(state: RngState): RandomDraw {
  const s = (state + 0x6d2b79f5) >>> 0;
  let t = s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, state: s };
}

/** Integer in [0, maxExclusive). */
export function nextInt(state: RngState, maxExclusive: number): { value: number; state: RngState } {
  const { value, state: nextState } = nextRandom(state);
  return { value: Math.floor(value * maxExclusive), state: nextState };
}

/** Fisher-Yates shuffle. Deterministic given `state`; returns the new RNG state to thread onward. */
export function shuffle<T>(items: readonly T[], state: RngState): { result: T[]; state: RngState } {
  const result = items.slice();
  let s = state;
  for (let i = result.length - 1; i > 0; i--) {
    const draw = nextInt(s, i + 1);
    s = draw.state;
    const j = draw.value;
    const a = result[i]!;
    const b = result[j]!;
    result[i] = b;
    result[j] = a;
  }
  return { result, state: s };
}
