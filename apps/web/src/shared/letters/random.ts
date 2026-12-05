// Where a letter tips or comes to lie is random but fixed: the same word tips
// the same letters on every render, and a heap is the same heap. So every
// choice comes from a generator seeded by the text it concerns.

const FNV_OFFSET = 2_166_136_261;
const FNV_PRIME = 16_777_619;
const MULBERRY_STEP = 0x6d_2b_79_f5;
const UINT32_RANGE = 4_294_967_296;

/* biome-ignore-start lint/suspicious/noBitwiseOperators: FNV-1a and mulberry32 are defined in 32-bit integer operations. */
export const hashSeed = (text: string): number => {
  let hash = FNV_OFFSET;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, FNV_PRIME);
  }
  return hash >>> 0;
};

export type Random = () => number;

export const seededRandom = (seed: number): Random => {
  let state = seed >>> 0;
  return () => {
    state = (state + MULBERRY_STEP) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / UINT32_RANGE;
  };
};
/* biome-ignore-end lint/suspicious/noBitwiseOperators: FNV-1a and mulberry32 are defined in 32-bit integer operations. */

// The characters of a text in a mixed order that follows from the seed.
export const shuffled = (text: string, seed: number): Array<string> => {
  const characters = text.split('');
  const random = seededRandom(seed);
  for (let last = characters.length - 1; last > 0; last -= 1) {
    const pick = Math.floor(random() * (last + 1));
    const held = characters[last] ?? '';
    characters[last] = characters[pick] ?? '';
    characters[pick] = held;
  }
  return characters;
};

export const clamp = (value: number, low: number, high: number): number =>
  Math.max(low, Math.min(high, value));
