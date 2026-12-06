import { describe, expect, it } from 'bun:test';
import type { Box } from './pile';
import { newFloor, raise, settle, stemSide } from './pile';

const slab: Box = { character: 'm', width: 40, height: 20 };
const block: Box = { character: 'o', width: 40, height: 40 };
const plank: Box = { character: 'l', width: 80, height: 10 };

describe('letters coming to rest in a pile', () => {
  it('rests a letter flat on an empty floor', () => {
    const resting = settle(newFloor(200), slab, 100, 0);
    expect(resting.stable).toBe(true);
    expect(resting.angle).toBe(0);
    expect(resting.middle).toBeCloseTo(slab.height / 2, 5);
    expect(resting.top).toBeCloseTo(slab.height, 5);
  });

  it('rests the next letter on the one that lies there', () => {
    const floor = newFloor(200);
    raise(floor, slab, settle(floor, slab, 100, 0));
    const resting = settle(floor, slab, 100, 0);
    expect(resting.stable).toBe(true);
    expect(resting.middle).toBeCloseTo(slab.height * 1.5, 5);
  });

  it('tips a letter that is carried on one side only until its other end comes down', () => {
    const floor = newFloor(240);
    raise(floor, block, settle(floor, block, 40, 0));
    // The plank's middle lies beyond the block's edge, so the block alone
    // cannot carry it.
    const resting = settle(floor, plank, 75, 0);
    expect(resting.stable).toBe(true);
    expect(Math.abs(resting.angle)).toBeGreaterThan(0.2);
    expect(resting.carriedFrom).toBeLessThan(resting.x);
    expect(resting.carriedTo).toBeGreaterThan(resting.x);
  });

  it('lays a letter on the side of its stem', () => {
    expect(stemSide('b')).toBe(-1);
    expect(stemSide('d')).toBe(1);
    expect(stemSide('o')).toBe(0);
  });
});
