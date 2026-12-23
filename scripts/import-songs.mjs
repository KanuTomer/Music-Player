// Turns the playlist CSVs in import/ into src/data/songs.json. Run it on your own computer:
//   npm run import-songs
//   npm run import-songs -- --dir import/sample
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Innertube, Log } from "youtubei.js";
import { TAPES, cleanTitle, foldBpm, readSongs, scoreMatch, tapeForFile } from "./lib.mjs";

const WEAK = 0.8; // below this, a match is listed for checking
const WRONG = 0.6; // below this, it is probably another song, so it stays out
const PAUSE = 1500; // between songs, so YouTube isn't flooded
const args = process.argv.slice(2);
const dir = args.includes("--dir") ? args[args.indexOf("--dir") + 1] : "import";
const cacheFile = "import/cache.json";
const overridesFile = "scripts/overrides.json";
const json = (file, fallback) => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : fallback);

const lists = {};
for (const file of readdirSync(dir).filter((name) => name.toLowerCase().endsWith(".csv"))) {
  if (file === "review.csv") continue;
  const tape = tapeForFile(file);
  if (!tape) {
    console.error(`Skipped ${file}: the name matches none of ${TAPES.join(", ")}`);
    process.exitCode = 1;
    continue;
  }
  if (lists[tape]) throw new Error(`Two CSVs for ${tape}. Remove the older one.`);
  lists[tape] = readSongs(readFileSync(join(dir, file), "utf8"));
}
const missing = TAPES.filter((tape) => !lists[tape]?.length);
if (missing.length) {
  console.error(`No songs for: ${missing.join(", ")}. songs.json was not changed.`);
  process.exit(1);
}

Log.setLevel(Log.Level.NONE);
const youtube = await Innertube.create({ location: "IN" });
const cache = json(cacheFile, {});
const overrides = json(overridesFile, {});
// Not every source has tempos, so a run never loses the ones already known.
const earlier = Object.values(json("src/data/songs.json", {})).flat();
const tempos = new Map(earlier.map((song) => [song.id, song.bpm]));
const known = (key) => new Set(earlier.filter((song) => song[key]).map((song) => song.video));
const withBeats = known("beats");
const withLevels = known("levels");

// YouTube answers 401 or 403 here for videos that can't be played on other sites.
async function embeddable(id) {
  const link = encodeURIComponent(`https://www.youtube.com/watch?v=${id}`);
  const answer = await fetch(`https://www.youtube.com/oembed?format=json&url=${link}`);
  if (answer.ok) return true;
  if ([400, 401, 403, 404].includes(answer.status)) return false;
  throw new Error(`YouTube answered ${answer.status}`);
}

async function lookUp(song) {
  const query = `${cleanTitle(song.title)} ${song.artist.split(", ")[0]}`;
  const candidates = [];
  for (const type of ["song", "video"]) {
    const result = await youtube.music.search(query, { type });
    const shelf = type === "song" ? result.songs : result.videos;
    for (const item of (shelf?.contents ?? []).slice(0, 6)) {
      if (!item.id || candidates.some((c) => c.id === item.id)) continue;
      const found = {
        id: item.id,
        title: item.title ?? "",
        artist: (item.artists ?? item.authors ?? []).map((a) => a.name).join(", "),
        seconds: item.duration?.seconds ?? 0,
      };
      // Official song audio wins a near tie with a video.
      candidates.push({ ...found, score: scoreMatch(song, found) - (type === "video" ? 0.05 : 0) });
    }
    if (candidates.filter((c) => c.score >= WEAK).length >= 2) break;
  }
  candidates.sort((a, b) => b.score - a.score);
  const usable = [];
  for (const candidate of candidates.slice(0, 5)) {
    if (usable.length === 2 || (usable.length && candidate.score < WEAK)) break;
    if (await embeddable(candidate.id)) usable.push(candidate);
  }
  return usable;
}

const jobs = TAPES.flatMap((tape) => lists[tape].map((song) => ({ tape, song })));
const failed = [];
let refused = false;
// One song at a time, saved as it goes: a stopped run carries on from here next time.
for (const { song } of jobs) {
  if (cache[song.id]) continue;
  try {
    cache[song.id] = await lookUp(song);
    writeFileSync(cacheFile, JSON.stringify(cache, null, 1));
  } catch (error) {
    if (/\b(403|429)\b/.test(error.message)) {
      refused = true;
      break;
    }
    failed.push(`${song.title} (${song.artist}): ${error.message}`);
  }
  await new Promise((done) => setTimeout(done, PAUSE));
}

const quote = (value) => `"${String(value).replaceAll('"', '""')}"`;
const review = [["tape", "id", "title", "artist", "score", "found title", "found artist", "video"].join(",")];
const output = {};
for (const tape of TAPES) {
  output[tape] = [];
  for (const song of lists[tape]) {
    const [best, backup] = cache[song.id] ?? [];
    const video = overrides[song.id] ?? (best?.score >= WRONG ? best.id : undefined);
    if (!overrides[song.id] && cache[song.id] && (!best || best.score < WEAK)) {
      review.push(
        [tape, song.id, song.title, song.artist, best?.score ?? 0, best?.title ?? "", best?.artist ?? "", best?.id ?? ""]
          .map(quote)
          .join(","),
      );
    }
    if (!video) continue;
    output[tape].push({
      id: song.id,
      title: cleanTitle(song.title),
      artist: song.artist,
      seconds: song.seconds || best?.seconds || 0,
      bpm: foldBpm(song.bpm) || tempos.get(song.id) || 0,
      video,
      ...(backup && backup.id !== video ? { backup: backup.id } : {}),
      ...(withLevels.has(video) ? { levels: true } : {}),
      ...(withBeats.has(video) ? { beats: true } : {}),
    });
  }
  console.log(`${tape}: ${output[tape].length} of ${lists[tape].length}`);
}
writeFileSync("src/data/songs.json", `${JSON.stringify(output, null, 1)}\n`);
writeFileSync("import/review.csv", `${review.join("\n")}\n`);
console.log(`${review.length - 1} to check in import/review.csv`);
if (refused) {
  console.error("YouTube is refusing searches for now. Wait a few hours, then run this again: it continues from here.");
  process.exitCode = 1;
}
if (failed.length) {
  console.error(`Could not look up:\n${failed.join("\n")}`);
  process.exitCode = 1;
}
