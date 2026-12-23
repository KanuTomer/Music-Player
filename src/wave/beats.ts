// What is known in advance about how a song moves, and lining it up with YouTube's copy.
import { LevelTrack } from "./levels";

export type Track = {
  shift: number; // seconds this recording runs ahead of the one that was measured
  reach: number; // how far off it could be, either way
  hit(seconds: number): number; // 0 to 1: how likely a beat lands here
};

/** Only the beats of a song, found by scripts/import-beats.mjs. */
export class BeatTrack implements Track {
  readonly reach = 0.6;
  private times: number[] = [];
  private last = 0;

  constructor(
    gaps: number[],
    readonly bands: number[] | null = null,
    public shift = 0,
  ) {
    let time = 0;
    for (const gap of gaps) this.times.push((time += gap / 1000));
  }

  /** How many beats have passed, with the part of the current one, at a point in the song. */
  at(seconds: number) {
    const { times } = this;
    const time = seconds + this.shift;
    const end = times.length - 1;
    // Usually still in the beat found last time.
    if (!(times[this.last]! <= time && time < (times[this.last + 1] ?? Infinity))) {
      let low = 0;
      let high = end;
      while (low < high) {
        const middle = (low + high + 1) >> 1;
        if (times[middle]! <= time) low = middle;
        else high = middle - 1;
      }
      this.last = low;
    }
    // Before the first beat and after the last one, carry on at the nearest pace.
    const from = Math.min(this.last, end - 1);
    return from + (time - times[from]!) / (times[from + 1]! - times[from]!);
  }

  hit(seconds: number) {
    return Math.exp(-((this.distance(seconds) / 0.045) ** 2));
  }

  private distance(seconds: number) {
    const beat = this.at(seconds);
    const before = Math.min(this.times.length - 2, Math.max(0, Math.floor(beat)));
    const time = seconds + this.shift;
    return Math.min(Math.abs(time - this.times[before]!), Math.abs(time - this.times[before + 1]!));
  }
}

const loaded = new Map<string, Promise<BeatTrack | LevelTrack | null>>();
const SHIFTS = "sidetape-beat-shifts";

function savedShifts(): Record<string, number> {
  try {
    return (JSON.parse(localStorage.getItem(SHIFTS) ?? "{}") as Record<string, number> | null) ?? {};
  } catch {
    return {};
  }
}

export function loadTrack({ video, levels, beats }: { video: string; levels?: boolean; beats?: boolean }) {
  if (!levels && !beats) return Promise.resolve(null);
  let track = loaded.get(video);
  if (!track) {
    const shift = savedShifts()[video] ?? 0;
    track = fetch(levels ? `/levels/${video}.bin` : `/beats/${video}.json`)
      .then(async (answer) => {
        if (!answer.ok) return null;
        if (levels) return new LevelTrack(new Uint8Array(await answer.arrayBuffer()), shift);
        const { gaps, bands } = (await answer.json()) as { gaps: number[]; bands: number[] | null };
        return gaps.length > 2 ? new BeatTrack(gaps, bands, shift) : null;
      })
      .catch(() => null); // the song keeps to its tempo
    loaded.set(video, track);
  }
  return track;
}

const STEP = 0.02;
const NEEDED = 20; // seconds of music
const DELAY = 0.05; // how late a hit shows up in the analyser

/**
 * YouTube's copy of a song can start earlier or later than the one that was measured. While
 * listening live, this tries every small shift and finds where the bass hits fall together.
 */
export class Aligner {
  private steps: number; // to either side
  private scores: Float64Array;
  private before = 1;
  private heard = 0;

  constructor(private track: Track) {
    this.steps = Math.round(track.reach / STEP);
    this.scores = new Float64Array(this.steps * 2 + 1);
  }

  /** Returns the right shift once it is sure, or null. */
  hear(seconds: number, bass: number, passed: number) {
    const rise = Math.max(0, bass - this.before);
    this.before = bass;
    this.heard += passed;
    if (rise > 0.05) {
      const { track } = this;
      const kept = track.shift;
      for (let i = 0; i < this.scores.length; i += 1) {
        track.shift = (i - this.steps) * STEP;
        this.scores[i]! += rise * track.hit(seconds - DELAY);
      }
      track.shift = kept;
    }
    if (this.heard < NEEDED) return null;
    this.heard = 0;
    const best = Math.max(...this.scores);
    const average = this.scores.reduce((sum, score) => sum + score, 0) / this.scores.length;
    if (best < average * 1.5) return null;
    // Shifts a whole beat apart look alike. The smallest one is right.
    let found = this.steps * 2;
    this.scores.forEach((score, i) => {
      if (score > best * 0.94 && Math.abs(i - this.steps) < Math.abs(found - this.steps)) found = i;
    });
    return (found - this.steps) * STEP;
  }
}

export function saveShift(video: string, shift: number) {
  try {
    localStorage.setItem(SHIFTS, JSON.stringify({ ...savedShifts(), [video]: Number(shift.toFixed(2)) }));
  } catch {
    // Private windows can refuse storage. The correction still holds until the page closes.
  }
}
