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

/** Brightness of a line: full in the middle, melting away to nothing at the outermost. */
export function taper(line: number) {
  const d = Math.abs(line - MIDDLE) / MIDDLE;
  return Math.exp(-((d / 0.55) ** 2)) * (1 - ease((d - 0.6) / 0.4));
}
/** 0 for the middle third, rising to 1 at the edges, like a camera focused on the centre. */
export const blur = (line: number) => ease((Math.abs(line - MIDDLE) / MIDDLE - 0.3) / 0.7);

/** A sine pulled into a triangle. The corners stay slightly round, so they don't flicker as they move. */
const CORNER = 0.94;
const jag = (angle: number) => Math.asin(Math.sin(angle) * CORNER) / Math.asin(CORNER);

/**
 * The deck, in the direction the tape runs. Along is left to right on wide screens and top to
 * bottom on tall ones; across is the other axis.
 */
export type Deck = {
  from: number; // where the cassette starts, along
  to: number; // where it ends
  mouth: number; // where the tape leaves it, across
  centre: number; // the middle of the fan, across
  reach: number; // distance over which the lines fan out
  length: number; // size of the screen, along
  scale: number;
  span: number; // size of the screen, across
};

export type Motion = { drift: number; travel: number; fan: number; stir: number; pulse: ArrayLike<number> };

/** 0 inside the player, 1 where the lines have fanned out. */
export function openness(along: number, deck: Deck) {
  const t = clamp01(Math.max(deck.from - along, along - deck.to, 0) / deck.reach);
  // Flattens out gradually, so no bend shows where the fan ends.
  return 1 - (1 - t * t) ** 3;
}

/** Fades to nothing towards the sides of the screen, for lines the music pushes that far. */
export const edgeFade = (across: number, span: number) => ease(Math.min(across, span - across) / (span * 0.24));

type Point = {
  line: number;
  d: number; // -1 for the first line, 0 for the middle one, 1 for the last
  rest: number; // where the line lies when nothing moves
  half: number; // half the height of the fan
  x: number; // place along the screen, one wavelength per full turn
  out: number; // distance from the player
  time: number; // moves with the music
  drift: number; // moves by itself
  stir: number; // how strongly the music moves this place now
  calm: number; // smaller while the lines are gathered in
  wave: WaveCharacter;
};

/** One function per kind of motion. Each returns how far a line is from the middle of the fan. */
const FORMS: Record<WaveForm, (point: Point) => number> = {
  tangle({ line, rest, x, time, drift, stir, calm, wave }) {
    const own = Math.sin(line * 2.4) * 0.9;
    const trail = line * 0.95;
    const sway = wave.drift * Math.sin(x * 0.62 + drift + trail * 0.8 + own) * calm;
    const swell = wave.swell * (0.12 + 1.5 * stir) * Math.sin(x * (1 + own * 0.12) - time + trail + own);
    return rest + (sway + swell) * (1 - 0.3 * blur(line));
  },

  // The space between lines opens and closes, so they gather into folds that drift across.
  curtain({ d, rest, half, x, time, drift, stir, calm, wave }) {
    const fold = Math.sin(d * 7 + x * 1.1 - time * 0.6 + 1.2 * Math.sin(x * 0.5 + drift));
    const sway = Math.sin(x * 0.45 + drift * 1.3 + d * 1.5);
    return rest + half * 0.15 * fold * (0.7 + 0.8 * stir) + (wave.drift + wave.swell * stir) * sway * calm;
  },

  // The jags stay in place and bursts travel through them, away from the player.
  shock({ line, d, rest, x, out, time, drift, stir, calm, wave }) {
    const burst = 0.16 + 0.84 * (0.5 + 0.5 * Math.cos((out / wave.length) * Math.PI * 2 - time)) ** 3;
    const spikes = 0.62 * jag((out / 88) * Math.PI * 2 + line * 0.22) + 0.38 * jag((out / 141) * Math.PI * 2 - line * 0.35);
    const sway = wave.drift * Math.sin(x + drift + d);
    return rest + sway * calm + calm * wave.swell * burst * spikes * (0.35 + 1.4 * stir) * (1 - 0.35 * Math.abs(d));
  },

  // Leaning crests: slow to rise and quick to fall, with the lines packed together on the steep side.
  surf({ d, rest, x, time, drift, stir, calm, wave }) {
    const phase = x - time + d * 1.1 + 0.4 * Math.sin(drift);
    const crest = Math.sin(phase + 0.8 * Math.sin(phase));
    return rest + (wave.drift + wave.swell * (0.6 + 1.1 * stir)) * crest * calm * (1 - 0.3 * d);
  },

  // The fan turns over like a sheet of film. It is slightly curved, so it never closes to a point.
  ribbon({ d, rest, half, x, time, drift, stir, calm, wave }) {
    const turn = x - time * 0.6 + drift * 0.4;
    const curve = half * 0.2 * Math.sin(turn) * (1 - 2 * d * d);
    return rest * Math.cos(turn) + curve + (wave.drift + 3 * wave.swell * stir) * Math.sin(x * 0.55 + drift + d * 0.8) * calm;
  },

  // Five ranges of hills. The nearest are lowest, largest and pass quickest.
  hills({ d, rest, x, time, drift, stir, calm, wave }) {
    const layer = Math.min(4, Math.floor(((d + 1) / 2) * 5));
    const near = layer / 4;
    const place = x / (0.65 + 0.75 * near) - time * (0.25 + 1.05 * near) + layer * 2.1;
    const hill = 0.7 * Math.sin(place) + 0.3 * Math.sin(place * 2.3 + layer);
    return rest - (wave.swell * (0.55 + 0.75 * near) * (0.7 + 0.7 * stir) * hill + wave.drift * Math.sin(drift + layer)) * calm;
  },
};

/** Height across the screen of one line at one point along it. */
export function lineAt(line: number, along: number, deck: Deck, wave: WaveCharacter, motion: Motion) {
  const open = openness(along, deck);
  const position = Math.min(BANDS - 1.001, Math.max(0, (along / deck.length) * BANDS - 0.5));
  const band = Math.floor(position);
  const low = motion.pulse[band] ?? 0;
  const local = low + ((motion.pulse[band + 1] ?? low) - low) * ease(position - band);
  // Bass moves the whole wave. The other sounds move their own part of it, from left to right.
  const beat = ((motion.pulse[0] ?? 0) + (motion.pulse[1] ?? 0)) / 2;
  const stir = (0.45 * beat + 0.7 * local) * motion.stir;

  // The whole fan fits on the screen, so its fade to black is never cut off.
  const offset = line - MIDDLE;
  const gap = Math.min(wave.gap, deck.span / deck.scale / (LINES - 1)) * motion.fan;
  const height = FORMS[wave.form]({
    line,
    d: offset / MIDDLE,
    rest: offset * gap,
    half: MIDDLE * gap,
    x: (along / deck.scale) * ((Math.PI * 2) / wave.length),
    out: Math.max(deck.from - along, along - deck.to, 0) / deck.scale,
    time: motion.travel * 2,
    drift: motion.drift * 0.45,
    stir,
    calm: 0.35 + 0.65 * motion.fan,
    wave,
  });
  // Inside the cassette the lines lie almost on top of each other, like tape.
  const bundle = offset * 0.15;
  return deck.mouth + (deck.centre - deck.mouth) * open + (bundle + (height - bundle) * open) * deck.scale;
}
