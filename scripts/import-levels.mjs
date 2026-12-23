// Measures music files on this computer, so the wave can follow the real sound of those songs.
// Only the movement of seven bands is saved, never the music. The files are only read.
//   npm run import-levels -- "C:/path/to/Music"
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { fileURLToPath } from "node:url";
import { measure, movement, pack } from "./levels.mjs";

const songsFile = "src/data/songs.json";
const folder = "public/levels";

if (isMainThread) await main();
else await work();

async function main() {
  const music = process.argv[2];
  if (!music || !existsSync(music)) throw new Error("Give the folder with your music files");
  const { parseFile } = await import("music-metadata");
  const { matchFiles } = await import("./match-files.mjs");

  const paths = readdirSync(music, { recursive: true }).filter((name) => /\.mp3$/i.test(name)).map((name) => join(music, name));
  const files = [];
  await inParallel(8, paths, async (path) => {
    try {
      const { common, format } = await parseFile(path, { skipCovers: true });
      files.push({ path, title: common.title, artist: common.artist, seconds: format.duration ?? 0 });
    } catch (error) {
      console.error(`${path}: ${error.message}`);
    }
  });
  const songs = [...new Map(Object.values(JSON.parse(readFileSync(songsFile, "utf8"))).flat().map((song) => [song.video, song])).values()];
  const found = [...matchFiles(songs, files).values()];
  console.log(`${files.length} files, ${found.length} of ${songs.length} songs`);

  mkdirSync(folder, { recursive: true });
  const jobs = found.filter(({ song }) => !existsSync(`${folder}/${song.video}.bin`)).map(({ song, file }) => ({ video: song.video, path: file.path }));
  let next = 0;
  await Promise.all(
    Array.from({ length: 5 }, () => new Promise((resolve, reject) => {
      const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { folder } });
      const send = () => (next < jobs.length ? worker.postMessage(jobs[next++]) : worker.terminate().then(resolve));
      worker.on("message", (problem) => {
        if (problem) console.error(problem);
        send();
      });
      worker.on("error", reject);
      send();
    })),
  );

  // Read again: another import may have saved meanwhile.
  const tapes = JSON.parse(readFileSync(songsFile, "utf8"));
  let count = 0;
  for (const song of Object.values(tapes).flat()) {
    if (existsSync(`${folder}/${song.video}.bin`)) {
      song.levels = true;
      count += 1;
    } else delete song.levels;
  }
  writeFileSync(songsFile, `${JSON.stringify(tapes, null, 1)}\n`);
  console.log(`Measured. ${count} playlist entries now follow their real sound.`);
}

async function work() {
  const { MPEGDecoder } = await import("mpg123-decoder");
  const decoder = new MPEGDecoder();
  await decoder.ready;
  parentPort.on("message", async ({ video, path }) => {
    try {
      const { channelData, sampleRate } = decoder.decode(readFileSync(path));
      await decoder.reset();
      const [left, right = left] = channelData;
      const both = left.map((value, i) => (value + right[i]) / 2);
      if (both.length < sampleRate * 20) throw new Error("too short after decoding");
      writeFileSync(`${workerData.folder}/${video}.bin`, pack(movement(measure(both, sampleRate))));
      parentPort.postMessage(null);
    } catch (error) {
      parentPort.postMessage(`${path}: ${error.message}`);
    }
  });
}

async function inParallel(workers, items, run) {
  let next = 0;
  await Promise.all(Array.from({ length: workers }, async () => {
    while (next < items.length) await run(items[next++]);
  }));
}
