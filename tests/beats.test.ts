import { describe, expect, it } from "vitest";
import { Aligner, BeatTrack } from "../src/wave/beats";
// @ts-expect-error plain JavaScript shared with the import script
import { packBeats, pickAnalysis, rankRecordings } from "../scripts/beats.mjs";

const song = { title: "Bone Machine - 2007 Remaster", artist: "Pixies", seconds: 183 };
const analysis = (length: number, count = 40) => ({
  "0": { metadata: { audio_properties: { length } }, rhythm: { bpm: 117, beats_position: Array.from({ length: count }, (_, i) => 0.5 + i * 0.513), beats_loudness_band_ratio: { mean: [0.5, 0.2, 0.1, 0.1, 0.05, 0.05] } } },
});

describe("importing beats", () => {
  it("keeps the studio version and drops live ones, other artists and other lengths", () => {
    const recording = (id: string, title: string, length: number, name = "Pixies", disambiguation = "") => ({ id, title, length, disambiguation, "artist-credit": [{ name }] });
    const ranked = rankRecordings(song, [
      recording("live", "Bone Machine", 183000, "Pixies", "live, 1988: London"),
      recording("far", "Bone Machine", 240000),
      recording("near", "Bone Machine", 185000),
      recording("right", "Bone Machine", 183100),
      recording("other", "Bone Machine", 183000, "Some Tribute Act"),
    ]);
    expect(ranked.map((r: { id: string }) => r.id)).toEqual(["right", "near"]);
  });
  it("takes the analysis closest in length, or none", () => {
    expect(pickAnalysis(song, { a: analysis(185), b: analysis(183.2), c: analysis(300) }).id).toBe("b");
    expect(pickAnalysis(song, { c: analysis(300), d: analysis(183, 4), e: {}, mbid_mapping: {} })).toBeNull();
  });
});

describe("beat track", () => {
  const gaps = [500, 500, 500, 600, 600, 600];
  it("counts beats through changes of pace, and before and after them", () => {
    const track = new BeatTrack(packBeats({ beats: [500, 1000, 1500, 2100, 2700, 3300], bands: null }).gaps);
    expect(track.at(0.5)).toBeCloseTo(0);
    expect(track.at(1.25)).toBeCloseTo(1.5);
    expect(track.at(2.4)).toBeCloseTo(3.5);
    expect(track.at(0)).toBeCloseTo(-1);
    expect(track.at(3.9)).toBeCloseTo(6);
    expect(track.at(0.75)).toBeCloseTo(0.5); // after a jump back
    expect(new BeatTrack(gaps, null, 0.25).at(0.25)).toBeCloseTo(0);
  });
  it.each([-0.32, 0, 0.14, 0.4])("finds a recording that is %f seconds off while listening", (offset) => {
    // Slightly uneven playing, as in real songs.
    const beats: number[] = [];
    for (let t = 300; t < 60000; t += 520 + 25 * Math.sin(t)) beats.push(t);
    const track = new BeatTrack(packBeats({ beats, bands: null }).gaps);
    const aligner = new Aligner(track);
    let found: number | null = null;
    for (let t = 0; t < 45 && found === null; t += 1 / 60) {
      const since = Math.min(...beats.map((b) => t - (b / 1000 - offset) - 0.05).filter((s) => s >= 0), 9);
      found = aligner.hear(t, Math.exp(-since * 9), 1 / 60);
    }
    const wrapped = Math.abs(found! - offset);
    expect(Math.min(wrapped, Math.abs(wrapped - 0.52))).toBeLessThan(0.05);
  });
});
