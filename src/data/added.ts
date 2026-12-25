// The tapes a visitor made from YouTube playlists. They are kept in the browser, and a link can carry
// one to somebody else: it holds the playlist and the look, and the songs are read again there.
import { useSyncExternalStore } from "react";
import { seedFrom } from "../wave/tempo";
import { TAPES, type Song, type Tape } from "./tapes";

/** Two answers about the music, and the name and colour that can be changed afterwards. */
export type Look = { name: string; loud: 0 | 1 | 2; mood: "night" | "day"; colour: number };
/** A length of 0 isn't known yet. */
export type Track = Pick<Song, "video" | "title" | "artist" | "seconds">;
export type Added = Look & { list: string; songs: Track[] };

const KEY = "sidetape.tapes";
const HIDDEN = "sidetape.removed"; // which of the six the visitor took away
export const MOST = 8; // as many as fit next to each other
export const NAME_LENGTH = 26;
const GUESS = 240; // seconds, for a song whose length isn't known yet

const colour = (plastic: string, stripe: string, deep: string, pale: string): Pick<Tape, "shell" | "light"> => ({ shell: { plastic, stripe, hub: "#f2efe8" }, light: [deep, pale] });
/** Four for the night, then four for the day. None is one of the six tapes' own. */
export const COLOURS = [
  colour("#5fb3a8", "#1fc7b0", "#00d9bd", "#8df5e6"),
  colour("#6d7fd0", "#4f6bff", "#3f5cff", "#a9b8ff"),
  colour("#b56bc0", "#d04be0", "#e03cff", "#f0a8ff"),
  colour("#a9c4cf", "#9fd4ea", "#7fd6ff", "#d9f3ff"),
  colour("#d8c34a", "#f2d21f", "#ffd60a", "#fff0a0"),
  colour("#7fc08a", "#4ed36c", "#39e468", "#b4ffc6"),
  colour("#c9606a", "#f0394a", "#ff2b3d", "#ff9aa2"),
  colour("#e0a98c", "#ffb48a", "#ff9a5c", "#ffd9c0"),
];
const HALF = COLOURS.length / 2;
/** Whose wave a tape gets, from calm to loud. */
const WAVES = { night: ["study", "alt", "punk"], day: ["shoegaze", "roadtrip", "rock"] };
const BPM = [96, 112, 126];

export const idOf = (list: string) => `yt-${list}`;
export const isList = (text: string) => /^[\w-]{10,80}$/.test(text);

/** Shortened to what fits on the label, at the end of a word if there is one. */
export function labelled(name: string) {
  const letters = [...name.replace(/\s+/g, " ").trim()];
  if (letters.length <= NAME_LENGTH) return letters.join("");
  const cut = letters.slice(0, NAME_LENGTH + 1).join("");
  return (cut.lastIndexOf(" ") > NAME_LENGTH / 2 ? cut.slice(0, cut.lastIndexOf(" ")) : letters.slice(0, NAME_LENGTH).join("")).trim();
}

/** A tape's first colour: its playlist decides, unless another tape already has that one. */
export function firstColour(list: string, mood: Look["mood"], others: Pick<Look, "colour">[] = mine) {
  const first = Math.floor(seedFrom(list) * HALF);
  const from = mood === "day" ? HALF : 0;
  const choices = Array.from({ length: HALF }, (_, step) => from + ((first + step) % HALF));
  return choices.find((each) => !others.some((other) => other.colour === each)) ?? choices[0]!;
}
/** The other mood, with the colour that has the same place in it. */
export const inMood = (look: Look, mood: Look["mood"]): Look => ({ ...look, mood, colour: (look.colour % HALF) + (mood === "day" ? HALF : 0) });

const own = new Map(TAPES.flatMap((tape) => tape.songs).map((song) => [song.video, song]));

export function asTape({ list, name, loud, mood, colour, songs }: Added): Tape {
  return {
    id: idOf(list),
    name: name || "My tape",
    ...COLOURS[colour]!,
    bpm: BPM[loud]!,
    wave: TAPES.find((tape) => tape.id === WAVES[mood][loud])!.wave,
    // A song that is also on one of the six brings along what is known about how it moves.
    songs: songs.map((song) => ({ ...(own.get(song.video) ?? { ...song, seconds: song.seconds || GUESS, bpm: 0 }), id: song.video })),
  };
}

function readLook(from: Record<string, unknown>): Look {
  const [loud, colour] = [Number(from.loud ?? 1), Number(from.colour ?? NaN)];
  const mood = from.mood === "night" ? "night" : "day";
  return { name: typeof from.name === "string" ? labelled(from.name) : "", loud: loud === 0 || loud === 2 ? loud : 1, mood, colour: COLOURS[colour] ? colour : mood === "day" ? HALF : 0 };
}

/** What was saved, without anything that has gone wrong. */
export function readAdded(text: string | null): Added[] {
  try {
    const saved = JSON.parse(text ?? "[]") as unknown;
    if (!Array.isArray(saved)) return [];
    return saved
      .filter((each) => isList(String(each?.list)) && Array.isArray(each.songs))
      .map((each) => ({
        ...readLook(each),
        list: String(each.list),
        songs: (each.songs as Track[])
          .filter((song) => typeof song?.video === "string" && typeof song.title === "string" && typeof song.artist === "string")
          .map(({ video, title, artist, seconds }) => ({ video, title, artist, seconds: Number(seconds) || 0 })),
      }))
      .filter((each) => each.songs.length > 0)
      .slice(0, MOST);
  } catch {
    return [];
  }
}

/** Which of the six are away. */
export function readRemoved(text: string | null): string[] {
  try {
    const saved = JSON.parse(text ?? "[]") as unknown;
    return Array.isArray(saved) ? TAPES.map((tape) => tape.id).filter((id) => saved.includes(id)) : [];
  } catch {
    return [];
  }
}

const stored = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

let mine = readAdded(stored(KEY));
let away = readRemoved(stored(HIDDEN));
let tapes: readonly Tape[] = [];
const listeners = new Set<() => void>();

function gather() {
  tapes = [...TAPES.filter((tape) => !away.includes(tape.id)), ...mine.map(asTape)];
  if (!tapes.length) tapes = TAPES; // the player is never without a tape
}
gather();

function change(next: Added[], gone = away, save = true) {
  [mine, away] = [next, gone];
  gather();
  if (save) {
    try {
      localStorage.setItem(KEY, JSON.stringify(mine));
      localStorage.setItem(HIDDEN, JSON.stringify(away));
    } catch {
      // No room, or a private window. The tapes are there until the page closes.
    }
  }
  for (const listener of listeners) listener();
}
// Another tab of the site has changed them.
if (typeof window !== "undefined") window.addEventListener("storage", ({ key }) => (key === KEY || key === HIDDEN) && change(readAdded(stored(KEY)), readRemoved(stored(HIDDEN)), false));

export const onTapes = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const allTapes = () => tapes;
export const useTapes = () => useSyncExternalStore(onTapes, allTapes, allTapes);
export const tapeById = (id: string | undefined) => tapes.find((tape) => tape.id === id) ?? tapes[0]!;
export const addedById = (id: string) => mine.find((each) => idOf(each.list) === id);
export const isFull = () => mine.length >= MOST;

export function put(added: Added) {
  change(mine.some((each) => each.list === added.list) ? mine.map((each) => (each.list === added.list ? added : each)) : [...mine, added]);
}
export function restyle(id: string, part: Partial<Look>) {
  const now = addedById(id);
  if (now) put({ ...now, ...part });
}
/** Takes a tape away. One of the six can come back; one that was added is gone. */
export const remove = (id: string) => (TAPES.some((tape) => tape.id === id) ? change(mine, [...away, id]) : change(mine.filter((each) => idOf(each.list) !== id)));
export const removedTapes = () => TAPES.filter((tape) => away.includes(tape.id));
export const putBack = (id: string) => change(mine, away.filter((each) => each !== id));

/** The part of a link after the #, and back. */
export const toLink = ({ list, name, loud, mood, colour }: Added) => `${new URLSearchParams({ tape: list, name, loud: `${loud}`, mood, colour: `${colour}` })}`;
export function fromLink(hash: string): ({ list: string } & Look) | null {
  const given = Object.fromEntries(new URLSearchParams(hash.replace(/^#/, "")));
  return isList(given.tape ?? "") ? { list: given.tape!, ...readLook(given) } : null;
}
