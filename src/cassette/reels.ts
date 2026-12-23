// Tenths of a millimetre, measured from a real 46-minute cassette.
export const FULL = 222;
export const EMPTY = 112;
/** Seconds an empty reel takes to turn once. */
const TURN = 3.2;

const share = (progress: number) => (Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0);

/** Radius of the tape on each reel. Area, not radius, moves steadily from left to right. */
export function tapeRadii(progress: number) {
  const done = share(progress);
  const radius = (part: number) => Math.sqrt(EMPTY ** 2 + (FULL ** 2 - EMPTY ** 2) * part);
  return { left: radius(1 - done), right: radius(done) };
}

/**
 * How far each reel has turned, in degrees, at a point in the song. Tape runs at one speed, so a
 * full reel turns slower than an empty one. This follows from the position alone, so the reels and
 * the tape on them always agree, whether playing, rewinding or skipping.
 */
export function reelAngles(progress: number, duration: number) {
  const { left, right } = tapeRadii(progress);
  const perUnit = (360 / TURN) * ((2 * EMPTY * Math.max(1, duration)) / (FULL ** 2 - EMPTY ** 2));
  return { left: (left - FULL) * perUnit, right: (EMPTY - right) * perUnit };
}

/** Shortens text and picks a size so it fits `width`. */
export function fitText(text: string, width: number, largest: number, smallest: number, letter: number) {
  const most = Math.floor(width / (smallest * letter));
  const shown = text.length > most ? `${text.slice(0, most - 1).trimEnd()}…` : text;
  return { shown, size: Math.min(largest, width / (shown.length * letter)) };
}
