/**
 * The Home screen's seed field. The engine seeds its RNG with `seed >>> 0`
 * (packages/engine/src/util/rng.ts), so only whole numbers from 0 to 2^32 - 1
 * name a game one-to-one; anything else would quietly play as some other
 * seed (12.7 as 12, 2^32 as 0). Blank means a random seed.
 */
export const MAX_SEED = 0xffff_ffff;

export type SeedInput =
  | { kind: "random" }
  | { kind: "seed"; seed: number }
  /** `reproSeed` is the seed of a pasted game-over string ("seed=8008 you=corp …") when the text is one. */
  | { kind: "invalid"; reproSeed: number | null };

/** The seed that a run of ASCII digits names, or null past MAX_SEED. Leading zeros don't change the number. */
function seedFromDigits(digits: string): number | null {
  const significant = digits.replace(/^0+(?=\d)/, "");
  if (significant.length > String(MAX_SEED).length) return null;
  const seed = Number(significant);
  return seed <= MAX_SEED ? seed : null;
}

export function parseSeed(text: string): SeedInput {
  const trimmed = text.trim();
  if (trimmed === "") return { kind: "random" };
  const seed = /^\d+$/.test(trimmed) ? seedFromDigits(trimmed) : null;
  if (seed !== null) return { kind: "seed", seed };
  const repro = /(?:^|\s)seed=(\d+)(?=\s|$)/.exec(trimmed);
  return { kind: "invalid", reproSeed: repro?.[1] ? seedFromDigits(repro[1]) : null };
}
