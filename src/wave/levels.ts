// How a song really moves, measured from its sound by scripts/import-levels.mjs.
import { BANDS } from "./envelope";

const RATE = 30;

export class LevelTrack {
  private frames: number;

  constructor(private data: Uint8Array) {
    this.frames = Math.floor((data.length * 2) / BANDS);
  }

  private level(frame: number, band: number) {
    if (frame < 0 || frame >= this.frames) return 0;
    const at = frame * BANDS + band;
    const pair = this.data[at >> 1]!;
    return (at % 2 ? pair & 15 : pair >> 4) / 15;
  }

  /** The seven band levels at a point in the song. */
  read(out: Float32Array, seconds: number) {
    const place = seconds * RATE;
    const frame = Math.floor(place);
    const part = place - frame;
    for (let band = 0; band < BANDS; band += 1) out[band] = this.level(frame, band) * (1 - part) + this.level(frame + 1, band) * part;
    return out;
  }
}
