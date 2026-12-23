// Pairs music files on this computer with songs in the playlists, by tags and length.
import { basename } from "node:path";
import { scoreMatch } from "./lib.mjs";

const strip = (name) => basename(name).replace(/\.\w+$/, "").replace(/^\d+(-\d+)?[\s.\-_]+/, "").trim();

/** Every reading of a file's title and artist worth trying: its tags, then its name. */
export function readings({ path, title, artist }) {
  const name = strip(path);
  const list = [];
  if (title) list.push({ title: strip(title), artist: artist ?? "" });
  const parts = name.split(/\s+[-–]\s+/);
  if (parts.length > 1) list.push({ title: parts.slice(1).join(" - "), artist: parts[0] }, { title: parts.slice(0, -1).join(" - "), artist: parts.at(-1) });
  if (artist) list.push({ title: name, artist });
  return list;
}

/** The best file for each song: same title, artist and version, and nearly the same length. */
export function matchFiles(songs, files) {
  const found = new Map();
  for (const song of songs) {
    for (const file of files) {
      const gap = Math.abs(file.seconds - song.seconds);
      if (gap > 5) continue;
      const score = Math.max(0, ...readings(file).map((reading) => scoreMatch(song, { ...reading, seconds: file.seconds })));
      const best = found.get(song.video);
      if (score >= 0.8 && (!best || score - gap * 0.02 > best.score - best.gap * 0.02)) found.set(song.video, { song, file, score, gap });
    }
  }
  return found;
}
