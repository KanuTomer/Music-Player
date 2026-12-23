// Pure helpers for the song importer, kept apart so they can be tested.

export const TAPES = ["shoegaze", "punk", "alt", "rock", "study", "roadtrip"];

const FILE_NAMES = {
  shoegaze: "shoegaze",
  punk: "punk",
  alt: "alt",
  altindie: "alt",
  altindierock: "alt",
  rock: "rock",
  study: "study",
  studyvibe: "study",
  roadtrip: "roadtrip",
};

/** Which tape a CSV belongs to, from its file name ("alt_indie_rock (1).csv" -> "alt"). */
export function tapeForFile(name) {
  const key = name
    .toLowerCase()
    .replace(/\.csv$/, "")
    .replace(/\(\d+\)/g, "")
    .replace(/[^a-z]/g, "");
  return FILE_NAMES[key] ?? null;
}

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  const source = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < source.length; i += 1) {
    const c = source[i];
    if (quoted) {
      if (c === '"' && source[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n") {
      row.push(cell.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell.replace(/\r$/, ""));
    rows.push(row);
  }
  return rows.filter((r) => r.some((value) => value.trim()));
}

function column(header, ...patterns) {
  for (const pattern of patterns) {
    const index = header.findIndex((name) => pattern.test(name.trim()));
    if (index >= 0) return index;
  }
  return -1;
}

/** Reads the columns Exportify and similar tools use. Throws if title or artist is missing. */
export function readSongs(text) {
  const [header, ...rows] = parseCsv(text);
  if (!header) return [];
  const at = {
    uri: column(header, /^(track|spotify) (uri|id)$/i, /^uri$/i),
    title: column(header, /^track name$/i, /^(title|song|name)$/i),
    artist: column(header, /^artist name/i, /^artists?$/i),
    ms: column(header, /duration.*ms/i),
    bpm: column(header, /^(tempo|bpm)$/i),
  };
  if (at.title < 0 || at.artist < 0) throw new Error("No track name or artist column found");
  const number = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0);
  return rows.map((row) => {
    const title = row[at.title].trim();
    const artist = row[at.artist]
      .split(/[;,]\s*/)
      .filter(Boolean)
      .join(", ");
    return {
      id: (at.uri >= 0 && row[at.uri]?.split(":").pop()) || slug(`${artist} ${title}`),
      title,
      artist,
      seconds: at.ms >= 0 ? Math.round(number(row[at.ms]) / 1000) : 0,
      bpm: at.bpm >= 0 ? number(row[at.bpm]) : 0,
    };
  });
}

export function normalise(value) {
  return value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

const slug = (value) => normalise(value).replace(/ /g, "-");

const EDITION = /remaster|deluxe|expanded|stereo|mono|bonus|anniversary|\bedition\b/i;

/** "Vapour Trail - 2001 Remaster" -> "Vapour Trail". Other suffixes stay. */
export function cleanTitle(title) {
  return title
    .replace(/\s*[([]([^)\]]*)[)\]]/g, (whole, inner) =>
      EDITION.test(inner) || /^(feat|with)\b/i.test(inner) ? "" : whole,
    )
    .replace(/\s+-\s+([^-]*)$/, (whole, tail) => (EDITION.test(tail) ? "" : whole))
    .trim();
}

function overlap(a, b) {
  const left = new Set(normalise(a).split(" ").filter(Boolean));
  const right = new Set(normalise(b).split(" ").filter(Boolean));
  if (!left.size || !right.size) return 0;
  let shared = 0;
  for (const word of left) if (right.has(word)) shared += 1;
  return (2 * shared) / (left.size + right.size);
}

const ALTERED = /\b(live|cover|karaoke|tribute|remix|sped up|slowed|instrumental|acoustic|demo|8 bit|lullaby)\b/;

/** 0 to 1: how sure we are that a YouTube Music result is this song. */
export function scoreMatch(song, found) {
  const wanted = cleanTitle(song.title);
  const title = overlap(wanted, cleanTitle(found.title));
  const names = song.artist.split(", ");
  const artist = Math.max(overlap(song.artist, found.artist), ...names.map((n) => overlap(n, found.artist)));
  const gap = Math.abs(song.seconds - found.seconds);
  const length = !song.seconds || !found.seconds ? 0.5 : Math.min(1, Math.max(0, 1 - (gap - 3) / 27));
  let score = 0.4 * title + 0.35 * artist + 0.25 * length;
  if (ALTERED.test(normalise(found.title)) && !ALTERED.test(normalise(song.title))) score -= 0.3;
  return Math.max(0, Number(score.toFixed(3)));
}

/** Halves or doubles a tempo into 70 to 140, so half- and double-time readings move alike. */
export function foldBpm(bpm) {
  if (!Number.isFinite(bpm) || bpm <= 0) return 0;
  let value = bpm;
  while (value >= 140) value /= 2;
  while (value < 70) value *= 2;
  return Number(value.toFixed(1));
}
