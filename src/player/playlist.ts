// Reads a YouTube playlist without a server or a key: YouTube's own player says which videos are in
// it and how long they are, and oEmbed, which any page may ask, what they are called.
import { isList, type Track } from "../data/added";
import { shuffled } from "./queue";
import { loadApi, type Deck } from "./youtube";

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const LIST_MS = 9000; // a playlist YouTube won't show gives no answer at all
const CUE_MS = 2500;
const UNSAID = 240; // seconds a song counts for when YouTube never says how long it is

/** The playlist in a link, or in what stands after "list=". */
export function listIn(text: string) {
  const link = text.trim();
  if (/^(PL|OLAK5uy_|RD)[\w-]+$/.test(link) && isList(link)) return link;
  try {
    const url = new URL(/^https?:\/\//i.test(link) ? link : `https://${link}`);
    const list = /(^|\.)(youtube\.com|youtu\.be)$/.test(url.hostname) ? url.searchParams.get("list") : null;
    return list && isList(list) ? list : null;
  } catch {
    return null;
  }
}

const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const JUNK = /official|oficial|\bvideo\b|\baudio\b|lyric|visuali[sz]er|remaster|\b(hd|hq|4k|mv|m\/v)\b/i;

/** What a video is called and who put it there -> the song and who it's by. */
export function tidy(video: string, channel: string): Pick<Track, "title" | "artist"> {
  // Uploaded by the label itself: the title is only the song.
  if (/ - Topic$/.test(channel)) return { title: video.trim(), artist: channel.replace(/ - Topic$/, "") };
  const by = /VEVO$/.test(channel) ? channel.replace(/VEVO$/, "").replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2") : channel;
  const name =
    video
      .replace(/\s*[([【]([^)\]】]*)[)\]】]/g, (whole, inner: string) => (JUNK.test(inner) ? "" : whole))
      .replace(/\s*[|｜].*$/, "")
      .replace(/\s+[-–—]\s*(full |lyrics? |hd )*(video|audio)( song)?\s*$/i, "")
      .replace(/[\s-–—:]+(official|oficial)( music| lyrics?)?( video| audio| mv| m\/v)?\s*$/i, "")
      .replace(/^[^\p{L}\p{N}"'“‘([]+|[\s–—-]+$/gu, "")
      .trim() || video.trim();
  const [, one, two] = name.match(/^(.+?)\s+[-–—]\s+(.+)$/) ?? [];
  if (one && two) {
    // Some write the song first.
    const swapped = plain(two) === plain(by) && plain(one) !== plain(by);
    return swapped ? { title: one, artist: two } : { title: two, artist: one };
  }
  const quoted = name.match(/^(.*?)\s*(?:'([^']+)'|"([^"]+)"|“([^”]+)”|‘([^’]+)’)$/);
  if (quoted?.[1]) return { title: (quoted[2] ?? quoted[3] ?? quoted[4] ?? quoted[5])!, artist: quoted[1] };
  return { title: name, artist: by };
}

type Name = { title: string; author_name: string };
/** null: YouTube won't show this one. */
async function nameOf(url: string, again = true): Promise<Name | null> {
  const answer = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`).catch(() => null);
  if (answer?.ok) return (await answer.json()) as Name;
  if (!again || (answer && answer.status < 500 && answer.status !== 429)) return null;
  await wait(1200);
  return nameOf(url, false);
}

/** A hidden, silent player of its own, so that whatever plays goes on. */
async function openDeck() {
  const api = await loadApi();
  const host = document.createElement("div");
  host.className = "youtube";
  host.inert = true;
  const target = document.createElement("div");
  host.append(target);
  document.body.append(host);
  let settled = () => {};
  const deck = await new Promise<Deck>((done) => {
    const made: Deck = new api.Player(target, {
      width: 200,
      height: 200,
      playerVars: { controls: 0, origin: window.location.origin },
      events: { onReady: () => done(made), onStateChange: ({ data }) => data === 5 && settled(), onError: () => settled() },
    });
  });
  deck.mute();
  return {
    async videos(list: string) {
      deck.cuePlaylist({ listType: "playlist", list });
      for (let waited = 0; waited < LIST_MS; waited += 150) {
        await wait(150);
        const found = deck.getPlaylist();
        if (found?.length) return [...new Set(found)];
      }
      return [];
    },
    /** 0 if YouTube doesn't say. */
    async length(videoId: string) {
      const ready = new Promise<void>((done) => (settled = done));
      deck.cueVideoById({ videoId });
      await Promise.race([ready, wait(CUE_MS)]);
      return Math.round(deck.getDuration() || 0);
    },
    close: () => host.remove(),
  };
}

export type Reading = { name: string; songs: Track[] };

/**
 * The songs of a playlist, shuffled. `tell` hears how many there are as soon as that is known. Those
 * that fill the first `side` seconds have their lengths, so that nothing on the page moves about later;
 * `measure` finds the others while the tape already plays.
 */
export async function readPlaylist(list: string, tell: (songs: number) => void, signal: AbortSignal, side: number): Promise<Reading> {
  const deck = await openDeck().catch(() => {
    throw new Error("YouTube didn't load. Check your connection or ad blocker, then reload.");
  });
  try {
    const videos = await deck.videos(list);
    signal.throwIfAborted();
    if (!videos.length) throw new Error("YouTube won't show that playlist here. Is it private?");
    tell(videos.length);
    const [about, ...names] = await Promise.all([nameOf(`https://www.youtube.com/playlist?list=${list}`), ...videos.map((video) => nameOf(`https://www.youtube.com/watch?v=${video}`))]);
    const known = videos.flatMap((video, index): Track[] => {
      const found = names[index];
      return found ? [{ video, seconds: 0, ...tidy(found.title, found.author_name) }] : [];
    });
    const songs = shuffled(known);
    if (!songs.length) throw new Error("YouTube doesn't let other sites play the songs on that playlist.");
    let filled = 0;
    for (const song of songs.slice(0, 20)) {
      signal.throwIfAborted();
      song.seconds = (await deck.length(song.video)) || UNSAID;
      if ((filled += song.seconds) >= side) break;
    }
    signal.throwIfAborted();
    return { name: about?.title.replace(/^Album - /, "") ?? "", songs };
  } finally {
    deck.close();
  }
}

/** Finds the lengths that are still missing, and hands them over a few at a time until `take` says no. */
export async function measure(songs: Track[], take: (lengths: Map<string, number>) => boolean) {
  const missing = songs.filter((song) => !song.seconds);
  if (!missing.length) return;
  const deck = await openDeck().catch(() => null);
  if (!deck) return;
  let found = new Map<string, number>();
  for (const [index, { video }] of missing.entries()) {
    found.set(video, (await deck.length(video)) || UNSAID);
    if (found.size < 12 && index < missing.length - 1) continue;
    if (!take(found)) break;
    found = new Map();
  }
  deck.close();
}
