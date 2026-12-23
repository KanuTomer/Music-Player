// Where the lines go. The motion follows Bandwave's apply_field (ui/main.cpp).
import type { WaveCharacter } from "../data/tapes";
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

/** A sine that can be pulled towards a triangle. The corners stay slightly round, so they don't flicker as they move. */
const CORNER = 0.94;
function swing(angle: number, edge: number) {
  const round = Math.sin(angle);
  return edge ? round + (Math.asin(round * CORNER) / Math.asin(CORNER) - round) * edge : round;
}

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

/** Height across the screen of one line at one point along it. */
export function lineAt(line: number, along: number, deck: Deck, wave: WaveCharacter, motion: Motion) {
  const open = openness(along, deck);
  const from = along / deck.scale;
  const offset = line - MIDDLE;
  const depth = 1 - 0.3 * blur(line);

  const position = Math.min(BANDS - 1.001, Math.max(0, (along / deck.length) * BANDS - 0.5));
  const band = Math.floor(position);
  const low = motion.pulse[band] ?? 0;
  const stir = low + ((motion.pulse[band + 1] ?? low) - low) * ease(position - band);

  const turn = (Math.PI * 2) / wave.length;
  const trail = line * wave.stagger;
  const tangle = wave.tangle * Math.sin(line * 2.4) * 0.9;
  const drift = wave.drift * Math.sin(from * turn * 0.62 + motion.drift * 0.45 + trail * 0.8 + tangle);
  const swell =
    wave.swell *
    (0.12 + 1.5 * stir) *
    motion.stir *
    swing(from * turn * (1 + tangle * 0.12) - motion.travel * 2 + trail + tangle, wave.edge);

  // The whole fan fits on the screen, so its fade to black is never cut off.
  const gap = Math.min(wave.gap, deck.span / deck.scale / (LINES - 1));
  const height = offset * gap * motion.fan + (drift * (0.35 + 0.65 * motion.fan) + swell) * depth;
  // Inside the cassette the lines lie almost on top of each other, like tape.
  const bundle = offset * 0.15;
  return deck.mouth + (deck.centre - deck.mouth) * open + (bundle + (height - bundle) * open) * deck.scale;
}
