import { describe, expect, it } from "vitest";
import { LevelTrack } from "../src/wave/levels";
import { BAND_EDGES } from "../src/wave/live";
// @ts-expect-error plain JavaScript shared with the import script
import { EDGES, RATE, measure, movement, pack } from "../scripts/levels.mjs";
// @ts-expect-error plain JavaScript shared with the import script
import { matchFiles } from "../scripts/match-files.mjs";

const SAMPLE_RATE = 44100;
/** A kick every half second and a hi-hat between them, quieter for the first half. */
function drums(seconds: number) {
  const out = new Float32Array(seconds * SAMPLE_RATE);
  for (let i = 0; i < out.length; i += 1) {
    const t = i / SAMPLE_RATE;
    const loud = t < seconds / 2 ? 0.12 : 0.7;
    const kick = Math.exp(-(t % 0.5) * 18) * Math.sin(2 * Math.PI * 60 * t);
    const hat = Math.exp(-((t + 0.25) % 0.5) * 40) * Math.sin(2 * Math.PI * 9000 * t);
    out[i] = loud * (kick + 0.3 * hat);
  }
  return out;
}

describe("measuring a file", () => {
  it("listens to the same bands as Listen live", () => {
    expect(EDGES).toEqual([...BAND_EDGES]);
  });
  it("puts tones in their own band", () => {
    [60, 150, 350, 800, 1800, 4000, 10000].forEach((hertz, band) => {
      const tone = Float32Array.from({ length: SAMPLE_RATE }, (_, i) => 0.2 * Math.sin((2 * Math.PI * hertz * i) / SAMPLE_RATE));
      const row = [...measure(tone, SAMPLE_RATE).slice(15 * 7, 16 * 7)] as number[];
      expect(row.indexOf(Math.max(...row))).toBe(band);
    });
  });
  it("follows kicks and hats at the right moments, and is calmer in the quiet half", () => {
    const track = new LevelTrack(pack(movement(measure(drums(40), SAMPLE_RATE))));
    const out = new Float32Array(7);
    const at = (seconds: number, band: number) => track.read(out, seconds)[band]!;
    for (const beat of [24, 27.5, 31]) {
      expect(at(beat + 0.02, 0)).toBeGreaterThan(at(beat + 0.3, 0) + 0.3);
      expect(at(beat + 0.27, 6)).toBeGreaterThan(at(beat + 0.02, 6) + 0.2);
    }
    expect(at(8.02, 0)).toBeLessThan(at(30.02, 0));
    expect([...track.read(out, 500)]).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect([...track.read(out, -3)].every((level) => level >= 0)).toBe(true);
  });
  it("saves a four-minute song in about 25 KB", () => {
    expect(pack(new Float32Array(240 * RATE * 7)).length).toBe(25200);
  });
});

describe("matching files", () => {
  const song = { video: "v", title: "Vapour Trail - 2001 Remaster", artist: "Ride", seconds: 258 };
  const file = (path: string, seconds = 258, title?: string, artist?: string) => ({ path, seconds, title, artist });
  const pick = (...files: object[]) => matchFiles([song], files).get("v")?.file.path;
  it("reads names and tags, and prefers the closest length", () => {
    expect(pick(file("Ride - Vapour Trail.mp3"))).toBeDefined();
    expect(pick(file("08 - Vapour Trail.mp3", 258, "Vapour Trail", "Ride"))).toBeDefined();
    expect(pick(file("a/Ride - Vapour Trail.mp3", 262), file("b/Ride - Vapour Trail.mp3", 258.2))).toBe("b/Ride - Vapour Trail.mp3");
  });
  it("refuses live versions, other songs and other lengths", () => {
    expect(pick(file("Ride - Vapour Trail (Live).mp3"), file("Ride - Seagull.mp3"), file("Ride - Vapour Trail.mp3", 300))).toBeUndefined();
  });
});
