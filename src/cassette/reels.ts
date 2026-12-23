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

/**
 * The reels as you see them. They have weight: they coast to a stop, ease back up to speed, and
 * wind quickly to a new place after a jump, never changing speed in a single frame.
 */
export class ReelMotion {
  left = 0;
  right = 0;
  private speed = 0; // seconds of tape per second
  private winding = false;

  constructor(
    public seconds: number,
    private duration: number,
  ) {
    const angles = reelAngles(this.progress, duration);
    this.left = angles.left;
    this.right = angles.right;
  }

  get progress() {
    return this.duration ? share(this.seconds / this.duration) : 0;
  }

  step(target: number, duration: number, moving: boolean, passed: number) {
    if (duration !== this.duration) {
      // Another song: the tape stays where it is on the reels and winds on from there.
      this.seconds = this.progress * duration;
      this.duration = duration;
    }
    const before = reelAngles(this.progress, duration);
    const time = Math.min(0.05, Math.max(0, passed));
    const gap = target - this.seconds;
    if (Math.abs(gap) > 1.2) this.winding = true;
    else if (Math.abs(gap) < 0.25) this.winding = false;
    // Small differences are made up unnoticeably while playing, and left alone when stopped.
    const wanted = this.winding ? gap * 5 : moving ? 1 + gap : 0;
    this.speed += (wanted - this.speed) * (1 - Math.exp(-time / (this.winding ? 0.05 : 0.22)));
    this.seconds = Math.min(duration, Math.max(0, this.seconds + this.speed * time));
    const after = reelAngles(this.progress, duration);
    // Any faster than this and the hubs would seem to flicker instead of spin.
    const most = 900 * time;
    this.left += Math.min(most, Math.max(-most, after.left - before.left));
    this.right += Math.min(most, Math.max(-most, after.right - before.right));
  }
}

/** Shortens text and picks a size so it fits `width`. */
export function fitText(text: string, width: number, largest: number, smallest: number, letter: number) {
  const most = Math.floor(width / (smallest * letter));
  const shown = text.length > most ? `${text.slice(0, most - 1).trimEnd()}…` : text;
  return { shown, size: Math.min(largest, width / (shown.length * letter)) };
}
