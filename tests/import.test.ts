import { describe, expect, it } from "vitest";
// @ts-expect-error plain JavaScript shared with the import script
import { cleanTitle, foldBpm, parseCsv, readSongs, scoreMatch, tapeForFile } from "../scripts/lib.mjs";

describe("reading playlists", () => {
  it("handles quotes, commas, line breaks in cells and Windows line endings", () => {
    expect(parseCsv('\uFEFFa,b\r\n"x, ""y""","1\n2"\r\n')).toEqual([["a", "b"], ['x, "y"', "1\n2"]]);
  });
  it("reads Exportify columns", () => {
    const text = 'Track URI,Track Name,Artist Name(s),Duration (ms),Tempo\nspotify:track:abc,Numb,"Linkin Park;Guest",187520,110.04';
    expect(readSongs(text)).toEqual([{ id: "abc", title: "Numb", artist: "Linkin Park, Guest", seconds: 188, bpm: 110.04 }]);
  });
  it("copes without a tempo or link, and refuses files that aren't playlists", () => {
    expect(readSongs("Track Name,Artist Name(s)\nSoon,mbv")[0]).toMatchObject({ id: "mbv-soon", bpm: 0, seconds: 0 });
    expect(() => readSongs("Colour,Size\nred,2")).toThrow();
  });
  it("finds the tape from the file name", () => {
    const names = ["Shoegaze.csv", "punk (1).csv", "alt_indie_rock.csv", "Rock.csv", "study_vibe.csv", "road_trip.csv", "jazz.csv"];
    expect(names.map(tapeForFile)).toEqual(["shoegaze", "punk", "alt", "rock", "study", "roadtrip", null]);
  });
});

describe("matching songs", () => {
  const song = { title: "Vapour Trail - 2001 Remaster", artist: "Ride", seconds: 258 };
  const found = (title: string, artist = "Ride", seconds = 258) => scoreMatch(song, { title, artist, seconds });
  it("drops edition notes but keeps real parts of a title", () => {
    expect(cleanTitle("Paranoid (2012 Remaster)")).toBe("Paranoid");
    expect(cleanTitle("Holiday / Boulevard of Broken Dreams")).toBe("Holiday / Boulevard of Broken Dreams");
    expect(cleanTitle("Break on Through (To the Other Side)")).toBe("Break on Through (To the Other Side)");
    expect(cleanTitle("Pearl - Edit")).toBe("Pearl - Edit");
  });
  it("accepts the song and rejects live versions, covers and other artists", () => {
    expect(found("Vapour Trail")).toBe(1);
    expect(found("Vapour Trail (Live at Reading)")).toBeLessThan(0.8);
    expect(found("Vapour Trail", "Some Tribute Band", 190)).toBeLessThan(0.6);
  });
  it("folds tempos into one range", () => {
    expect([180.9, 60, 140, 70, 0, Number.NaN].map(foldBpm)).toEqual([90.5, 120, 70, 70, 0, 0]);
  });
});
