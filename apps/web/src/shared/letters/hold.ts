// How firmly a word stands is how well its card is remembered. A hold sets
// how many letters of the word tip, how tightly the word is set, and the
// spring a pushed letter swings on.

export type Hold = 'typed' | 'mark' | 'shaky' | 'settling' | 'firm' | 'held';

export type HoldSpring = {
  // Degrees. Above zero, a few letters of the word come loose and tip.
  readonly lean: number;
  // Tracking in em. A word that holds is set tighter.
  readonly tracking: number;
  readonly stiffness: number;
  readonly damping: number;
  // How strongly a swinging letter pulls its neighbors along.
  readonly coupling: number;
  // How much of a push the letters take. Zero: the word does not move.
  readonly gain: number;
};

const COUPLING_SHARE = 0.3;

type Tuning = {
  readonly lean: number;
  readonly tracking: number;
  // Swings per second, and how quickly a swing dies down (1: at once).
  readonly frequency: number;
  readonly dampingRatio: number;
  readonly gain: number;
};

const spring = (tuning: Tuning): HoldSpring => {
  const angular = 2 * Math.PI * tuning.frequency;
  const stiffness = angular * angular;
  return {
    lean: tuning.lean,
    tracking: tuning.tracking,
    stiffness,
    damping: 2 * tuning.dampingRatio * angular,
    coupling: stiffness * COUPLING_SHARE,
    gain: tuning.gain,
  };
};

const FIRM_TRACKING = -0.028;

export const HOLDS: Readonly<Record<Hold, HoldSpring>> = {
  // Just typed: set like the text field it replaces, straight and still.
  typed: spring({
    lean: 0,
    tracking: -0.014,
    frequency: 10,
    dampingRatio: 1,
    gain: 0,
  }),
  // The name of the app in the top bar: set like the text it replaces,
  // straight, and it gives to a push and settles soon. It is small, so a
  // pointer is past each letter within a move or two, and each of those
  // pushes harder than it would push a large word.
  mark: spring({
    lean: 0,
    tracking: -0.02,
    frequency: 2.8,
    dampingRatio: 0.32,
    gain: 2.5,
  }),
  // Remembered for under two days, or missed several times.
  shaky: spring({
    lean: 9,
    tracking: FIRM_TRACKING,
    frequency: 1.7,
    dampingRatio: 0.2,
    gain: 1,
  }),
  // Two days to a week.
  settling: spring({
    lean: 4,
    tracking: FIRM_TRACKING,
    frequency: 2.7,
    dampingRatio: 0.24,
    gain: 0.55,
  }),
  // A week to a month.
  firm: spring({
    lean: 0,
    tracking: FIRM_TRACKING,
    frequency: 6,
    dampingRatio: 0.6,
    gain: 0.14,
  }),
  // Over a month: does not move.
  held: spring({
    lean: 0,
    tracking: -0.036,
    frequency: 10,
    dampingRatio: 1,
    gain: 0,
  }),
};

const SHAKY_BELOW_DAYS = 2;
const SETTLING_BELOW_DAYS = 7;
const FIRM_UP_TO_DAYS = 30;

// The hold of a card that comes back after this many days.
export const holdForDays = (days: number): Hold => {
  if (days < SHAKY_BELOW_DAYS) {
    return 'shaky';
  }
  if (days < SETTLING_BELOW_DAYS) {
    return 'settling';
  }
  return days <= FIRM_UP_TO_DAYS ? 'firm' : 'held';
};

const MILLISECONDS_PER_DAY = 86_400_000;

// The hold of a card that comes back at this time. A card with no further
// date is one that needs no more practice.
export const holdUntil = (dueAt: Date | null, now: Date): Hold =>
  dueAt === null
    ? 'held'
    : holdForDays((dueAt.getTime() - now.getTime()) / MILLISECONDS_PER_DAY);
