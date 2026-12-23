// Reads the six public Spotify playlists into import/*.csv, for `npm run import-songs`.
// Spotify's page shows at most 100 songs and no tempo. A CSV you exported yourself is never replaced.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const PLAYLISTS = {
  shoegaze: "351zG6ANbhV392yKL2v8T6",
  punk: "0XzajuBxkaPhN0LAfU4Gf5",
  alt_indie_rock: "502auonFI16P9wvs1tadgr",
  rock: "1ulVnx4rAHmY8HE0He9fgX",
  study_vibe: "08DNuxFfZ8OSMabMNNSC8v",
  road_trip: "2aDR7ozCq0Ef5O75Z7PykK",
};
const HEADER = "Track URI,Track Name,Artist Name(s),Duration (ms)";
const quote = (value) => `"${String(value).replaceAll('"', '""')}"`;

for (const [name, id] of Object.entries(PLAYLISTS)) {
  const file = `import/${name}.csv`;
  if (existsSync(file) && !readFileSync(file, "utf8").startsWith(HEADER + "\n")) {
    console.log(`${name}: kept your own export`);
    continue;
  }
  const answer = await fetch(`https://open.spotify.com/embed/playlist/${id}`, { headers: { "user-agent": "Mozilla/5.0" } });
  const data = (await answer.text()).match(/<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s);
  const songs = data && JSON.parse(data[1]).props?.pageProps?.state?.data?.entity?.trackList;
  if (!songs?.length) throw new Error(`Spotify's page for ${name} has changed or didn't load (${answer.status})`);
  const rows = songs.map((song) => [song.uri, song.title, song.subtitle.replace(/,\u00a0/g, ", "), song.duration].map(quote).join(","));
  writeFileSync(file, `${HEADER}\n${rows.join("\n")}\n`);
  console.log(`${name}: ${songs.length}${songs.length === 100 ? " (there may be more)" : ""}`);
}
