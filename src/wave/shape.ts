// Where the lines go. The motion follows Bandwave's apply_field (ui/main.cpp).
import type { WaveCharacter, WaveForm } from "../data/tapes";
import { BANDS } from "./envelope";

export const LINES = 47;
const MIDDLE = (LINES - 1) / 2;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
export const ease = (value: number) => {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
};

/** The shards of a burst: how many lines each has, how steeply it leaves the head and how fast it widens. */
const SHARDS = [
  { lines: 6, slope: -1.02, wide: 0.05 },
  { lines: 10, slope: -0.52, wide: 0.13 },
  { lines: 5, slope: -0.2, wide: 0.03 },
  { lines: 11, slope: 0.14, wide: 0.12 },
  { lines: 5, slope: 0.5, wide: 0.04 },
  { lines: 10, slope: 0.8, wide: 0.1 },
];
/** Which shard a line is in, and where: -1 on one edge, 1 on the other. */
const SHARD_OF = SHARDS.flatMap(({ lines }, shard) => Array.from({ length: lines }, (_, index) => ({ shard, across: (index / (lines - 1)) * 2 - 1 })));

/** Five ranges of hills: which one a line is in, and where, from 0 on its ridge to 1 at its foot. */
const RANGES = 5;
function inRange(line: number) {
  const place = ((line + 0.5) / LINES) * RANGES;
  const range = Math.min(RANGES - 1, Math.floor(place));
  return { range, down: place - range };
}

/** How bright a line is, and how far out of focus: like a camera focused on the middle of the wave. */
export function look(line: number, form: WaveForm): [bright: number, soft: number] {
  if (form === "burst") return [0.42 + 0.5 * SHARD_OF[line]!.across ** 4, 0];
  if (form === "hills") {
    const { range, down } = inRange(line);
    return [(0.55 + 0.1 * range) * (1 - 0.4 * down), 0.9 - 0.2 * range];
  }
  const d = Math.abs(line - MIDDLE) / MIDDLE;
  return [Math.exp(-((d / 1.05) ** 2)), ease((d - 0.3) / 0.7)];
}

/** The same "random" number from -1 to 1 every time. */
const chance = (seed: number) => {
  const x = Math.sin(seed * 127.1 + 11.7) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
};
/** Holds still, then snaps to the next of a row of chance values. */
const snapping = (time: number, seed: number) => {
  const step = Math.floor(time);
  const from = chance(step * 7.3 + seed);
  return from + (chance((step + 1) * 7.3 + seed) - from) * ease((time - step - 0.72) / 0.28);
};
/** Sends a straight line back and forth between two walls. */
const bounce = (value: number, wall: number) => {
  const round = (((value + wall) % (4 * wall)) + 4 * wall) % (4 * wall);
  return (round < 2 * wall ? round : 4 * wall - round) - wall;
};

/**
 * Where the wave starts and the page it fills, in pixels, as if it ran from left to right. On a page
 * that is taller than wide it runs down, so there the two are exchanged: `x` and `width` are measured
 * from the top, `y` and `height` from the left.
 */
export type Stage = {
  x: number; // the far side of the head
  y: number;
  reach: number; // distance over which the lines fan out
  width: number; // of the page
  height: number;
  scale: number;
};

export type Motion = { drift: number; travel: number; fan: number; stir: number; pulse: ArrayLike<number> };

/** Everything about one place along the page that is the same for all the lines. */
export type Column = {
  out: number; // how far from the head, in pixels
  far: number; // the same, from 0 at the head to 1 at the edge of the page
  open: number; // 0 at the head, 1 where the lines have fanned out
  x: number; // one wavelength per full turn
  time: number; // moves with the music
  drift: number; // moves by itself
  stir: number; // how strongly the music moves this place now
  angles: number[]; // of the shards of a burst
  knocked: number; // how far a burst is out of line here
};

export function columnAt(along: number, { x, reach, width, scale }: Stage, { form, length }: WaveCharacter, motion: Motion): Column {
  const out = Math.max(along - x, 0);
  // Flattens out gradually, so no bend shows where the fan ends.
  const open = 1 - (1 - clamp01(out / reach) ** 2) ** 3;
  const position = Math.min(BANDS - 1.001, Math.max(0, (along / width) * BANDS - 0.5));
  const band = Math.floor(position);
  const low = motion.pulse[band] ?? 0;
  const local = low + ((motion.pulse[band + 1] ?? low) - low) * ease(position - band);
  // Bass moves the whole wave. The other sounds move their own part of it, from left to right.
  const beat = ((motion.pulse[0] ?? 0) + (motion.pulse[1] ?? 0)) / 2;
  const stir = (0.45 * beat + 0.7 * local) * motion.stir;
  const column = { out, far: out / Math.max(1, width - x), open, x: (along / scale) * ((Math.PI * 2) / length), time: motion.travel * 2, drift: motion.drift * 0.45, stir, angles: [] as number[], knocked: 0 };
  if (form === "burst") {
    column.angles = SHARDS.map(({ slope }, shard) => slope + 0.2 * snapping(motion.travel * 0.5 + shard * 0.37, shard * 13) + 0.03 * Math.sin(motion.drift * 0.5 + shard * 2));
    // One strip in three. The rest stay dead straight, or it would only look shaky.
    const luck = chance(Math.floor(out / (58 * scale) - motion.travel * 0.8) * 3.1);
    column.knocked = 105 * scale * Math.max(0, stir - 0.1) * (Math.abs(luck) > 0.66 ? luck : 0) * clamp01(out / 260) * motion.fan;
  }
  return column;
}

/**
 * Punk's own way out of the head: not a wave but shards of light, dead straight, that bounce off
 * walls just off the page and cross like tartan. Hits throw them to new angles and knock
 * strips of the picture out of line, as if it had been cut up and pasted back together.
 */
function burst(line: number, { out, angles, knocked, stir }: Column, { y, height, scale }: Stage, fan: number) {
  const { shard, across } = SHARD_OF[line]!;
  // More lines towards the edges, which makes them hard.
  const edge = Math.sign(across) * Math.abs(across) ** 0.7;
  const straight = (angles[shard]! + edge * SHARDS[shard]!.wide * (0.75 + 1.3 * stir)) * out * fan;
  // The walls stand just off the page, far enough that not even the glow of a turn shows.
  const middle = height / 2;
  return middle + bounce(y - middle + straight + knocked, middle + 34 * scale) + (line - MIDDLE) * 0.15 * scale;
}

/** The outermost lines lie just off the page, so the wave reaches all the way to its edges. */
const FULL = 1.1;

/**
 * One function per kind of motion. `d` is where a line lies when nothing moves. Each returns the
 * height of that line on a page that runs from -1 at the top to 1 at the bottom.
 */
const FORMS: Record<Exclude<WaveForm, "burst">, (line: number, d: number, column: Column) => number> = {
  tangle(line, d, { x, time, drift, stir }) {
    const own = Math.sin(line * 2.4) * 0.9;
    const trail = line * 0.95;
    const sway = 0.05 * Math.sin(x * 0.62 + drift + trail * 0.8 + own);
    const swell = 0.13 * (0.12 + 1.5 * stir) * Math.sin(x * (1 + own * 0.12) - time + trail + own);
    return d + sway + swell;
  },

  // The space between lines opens and closes, so they gather into folds that drift across.
  curtain(_, d, { x, time, drift, stir }) {
    const fold = Math.sin(d * 7 + x * 1.1 - time * 0.6 + 1.2 * Math.sin(x * 0.5 + drift));
    const sway = Math.sin(x * 0.45 + drift * 1.3 + d * 1.5);
    return d + 0.16 * fold * (0.7 + 0.8 * stir) + (0.12 + 0.16 * stir) * sway;
  },

  // Leaning crests: slow to rise and quick to fall, with the lines packed together on the steep side.
  surf(_, d, { x, time, drift, stir }) {
    const phase = x - time + d * 1.1 + 0.4 * Math.sin(drift);
    const crest = Math.sin(phase + 0.8 * Math.sin(phase));
    return d + (0.16 + 0.25 * stir) * crest * (1 - 0.3 * d);
  },

  // The fan turns over like a sheet of film. It is slightly curved, so it never closes to a point.
  ribbon(_, d, { x, time, drift, stir }) {
    const turn = x - time * 0.6 + drift * 0.4;
    const curve = 0.2 * Math.sin(turn) * (1 - 2 * d * d);
    return d * Math.cos(turn) + curve + (0.05 + 0.16 * stir) * Math.sin(x * 0.55 + drift + d * 0.8);
  },

  // Five ranges of hills, seen from a car: the head is the horizon, and they spread out, grow and
  // quicken as they come closer. The nearest are lowest.
  hills(line, _, { far, time, drift, stir }) {
    const { range, down } = inRange(line);
    const near = range / (RANGES - 1);
    const road = Math.log(1 + far * 9);
    const place = road * (4.6 + 1.6 * near) - time * (0.4 + 0.45 * near) + range * 2.1;
    const hill = 0.68 * Math.sin(place) + 0.32 * Math.sin(place * 2.3 + range);
    const ground = -0.85 + 0.44 * (range + down);
    return ground - (0.13 + 0.12 * near) * (0.8 + 1.6 * stir) * hill - 0.02 * Math.sin(drift + range);
  },
};

/** Height on the page of one line at one place along it. */
export function lineAt(line: number, column: Column, stage: Stage, form: WaveForm, fan: number) {
  if (form === "burst") return burst(line, column, stage, fan);
  const { open, far } = column;
  const { y, scale } = stage;
  const middle = stage.height / 2;
  const height = FORMS[form](line, ((line - MIDDLE) / MIDDLE) * FULL, column);
  // At the head the lines lie almost on top of each other, like tape.
  const bundle = (line - MIDDLE) * 0.15 * scale * (1 - open);
  // Hills open out evenly, like a view. The rest leave the head in a curve.
  const spread = form === "hills" ? 1.12 * far ** 0.62 : open;
  return y + (middle - y) * Math.min(1, spread) + bundle + height * middle * spread * fan;
}
