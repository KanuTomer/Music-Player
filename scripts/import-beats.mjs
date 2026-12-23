// Finds the time of every beat for the songs in src/data/songs.json, from two free public
// databases: MusicBrainz (which recording is it?) and AcousticBrainz (where are its beats?).
// Slow on purpose, and safe to stop: run it again and it carries on.
//   npm run import-beats
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { packBeats, pickAnalysis, rankRecordings } from "./beats.mjs";

const PAUSE = 1200;
const TRIES = 8; // recordings of one song to look at, best first
const songsFile = "src/data/songs.json";
const cacheFile = "import/beats-cache.json";
const folder = "public/beats";
const json = (file, fallback) => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : fallback);
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

const tapes = json(songsFile, {});
const songs = [...new Map(Object.values(tapes).flat().map((song) => [song.video, song])).values()];
const cache = json(cacheFile, {});

// Both services are run by volunteers and often busy, so wait longer after every refusal.
async function ask(url, seconds) {
  for (let attempt = 1; attempt <= 6; attempt += 1) {
    await wait(PAUSE);
    try {
      const answer = await fetch(url, { headers: { "user-agent": "song-tempo-check/1.0" }, signal: AbortSignal.timeout(seconds * 1000) });
      if (answer.ok) return await answer.json();
      if (answer.status === 404) return null;
      if (![429, 500, 502, 503, 504].includes(answer.status)) throw Object.assign(new Error(`status ${answer.status}`), { final: true });
    } catch (error) {
      if (error.final) throw error;
    }
    await wait(1500 * attempt);
  }
  throw new Error("no answer");
}

const clean = (text) => text.replace(/["\\]/g, " ").trim();

async function find(song) {
  const title = clean(song.title.replace(/ - [^-]*$/, ""));
  const query = `recording:"${title}" AND artist:"${clean(song.artist.split(", ")[0])}"`;
  const found = await ask(`https://musicbrainz.org/ws/2/recording?fmt=json&limit=100&query=${encodeURIComponent(query)}`, 15);
  let fallback = null;
  for (const { id } of rankRecordings(song, found?.recordings ?? []).slice(0, TRIES)) {
    const answer = await ask(`https://acousticbrainz.org/api/v1/${id}/low-level`, 20);
    const best = answer && pickAnalysis(song, { [id]: { 0: answer } });
    if (best?.gap <= 1.5) return best;
    if (best && (!fallback || best.gap < fallback.gap)) fallback = best;
  }
  return fallback;
}

let missed = 0;
let inARow = 0;
for (const song of songs) {
  // Songs measured from a file already follow their real sound.
  if (song.video in cache || existsSync(`public/levels/${song.video}.bin`)) continue;
  try {
    cache[song.video] = await find(song);
    inARow = 0;
    writeFileSync(cacheFile, JSON.stringify(cache));
  } catch (error) {
    missed += 1;
    inARow += 1;
    console.error(`${song.title} (${song.artist}): ${error.message}`);
    if (inARow === 8) {
      console.error("The databases have stopped answering. Run this again later: it continues from here.");
      break;
    }
  }
}

if (existsSync(folder)) for (const file of readdirSync(folder)) rmSync(`${folder}/${file}`);
mkdirSync(folder, { recursive: true });
let known = 0;
for (const song of songs) if (cache[song.video]) {
  writeFileSync(`${folder}/${song.video}.json`, JSON.stringify(packBeats(cache[song.video])));
  known += 1;
}
// Read again: another import may have saved meanwhile.
const latest = json(songsFile, {});
for (const song of Object.values(latest).flat()) {
  if (cache[song.video]) song.beats = true;
  else delete song.beats;
}
writeFileSync(songsFile, `${JSON.stringify(latest, null, 1)}\n`);
console.log(`Beats for ${known} of ${songs.length} songs. ${songs.filter((s) => cache[s.video] === null).length} aren't in the database, ${missed} had no answer.`);
