// What is known in advance about how a song moves.
import { LevelTrack } from "./levels";

/** Only the beats of a song, found by scripts/import-beats.mjs. */
export class BeatTrack {
  private times: number[] = [];
  private last = 0;

  constructor(
    gaps: number[],
    readonly bands: number[] | null = null,
  ) {
    let time = 0;
    for (const gap of gaps) this.times.push((time += gap / 1000));
  }

  /** How many beats have passed, with the part of the current one, at a point in the song. */
  at(time: number) {
    const { times } = this;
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
}

const loaded = new Map<string, Promise<BeatTrack | LevelTrack | null>>();

export function loadTrack({ video, levels, beats }: { video: string; levels?: boolean; beats?: boolean }) {
  if (!levels && !beats) return Promise.resolve(null);
  let track = loaded.get(video);
  if (!track) {
    track = fetch(levels ? `/levels/${video}.bin` : `/beats/${video}.json`)
      .then(async (answer) => {
        if (!answer.ok) return null;
        if (levels) return new LevelTrack(new Uint8Array(await answer.arrayBuffer()));
        const { gaps, bands } = (await answer.json()) as { gaps: number[]; bands: number[] | null };
        return gaps.length > 2 ? new BeatTrack(gaps, bands) : null;
      })
      .catch(() => null); // the song keeps to its tempo
    loaded.set(video, track);
  }
  return track;
}
