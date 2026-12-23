import songs from "./songs.json";

export type TapeId = "shoegaze" | "punk" | "alt" | "rock" | "study" | "roadtrip";

export type Song = {
  id: string;
  title: string;
  artist: string;
  seconds: number;
  bpm: number;
  video: string;
  backup?: string;
};

/** How a tape's lines move. Lengths are in CSS pixels on a 900 px tall screen. */
export type WaveCharacter = {
  gap: number; // space between lines when fully fanned out
  drift: number; // height of the slow sway that never stops
  swell: number; // height the music adds
  length: number; // wavelength of the swell
  speed: number; // how fast the swell travels at 100 BPM
  stagger: number; // how far each line trails its neighbour
  tangle: number; // 0: lines keep their order, 1: they cross
  edge: number; // 0: round waves, 1: pointed ones
  punch: number; // share of the movement that lands on the beat
  blur: number; // softness of the outer lines
};

/** One maker's range: every cassette shares a layout and differs only in these. */
export type Shell = {
  clear: boolean; // see-through plastic, or solid with a window
  plastic: string;
  print: string; // ink on the plastic
  stripe: string;
  hub: string;
};

export type Tape = {
  id: TapeId;
  name: string;
  shell: Shell;
  light: readonly [string, string];
  bpm: number; // used when a song has no tempo
  wave: WaveCharacter;
  songs: Song[];
};

const lists = songs as Record<TapeId, Song[]>;

export const TAPES: readonly Tape[] = [
  {
    id: "shoegaze",
    name: "Shoegaze",
    shell: { clear: true, plastic: "#e57fae", print: "#ffe3ef", stripe: "#ff4f86", hub: "#fdf1f6" },
    light: ["#ff2a7f", "#a32bff"],
    bpm: 108,
    wave: { gap: 27, drift: 16, swell: 34, length: 760, speed: 0.75, stagger: 0.42, tangle: 0.1, edge: 0, punch: 0.15, blur: 2.4 },
    songs: lists.shoegaze,
  },
  {
    id: "punk",
    name: "Punk",
    shell: { clear: false, plastic: "#dddbd3", print: "#17171a", stripe: "#e0231f", hub: "#f5f4ef" },
    light: ["#ff0f2f", "#ff5a14"],
    bpm: 126,
    wave: { gap: 22, drift: 3, swell: 46, length: 240, speed: 1.9, stagger: 0.22, tangle: 0, edge: 1, punch: 0.9, blur: 0.5 },
    songs: lists.punk,
  },
  {
    id: "alt",
    name: "Alt/Indie Rock",
    shell: { clear: true, plastic: "#8b98a3", print: "#eef4f8", stripe: "#8fc4ff", hub: "#f2f4f5" },
    light: ["#2f7dff", "#8fe3ff"],
    bpm: 112,
    wave: { gap: 24, drift: 13, swell: 34, length: 430, speed: 1.2, stagger: 0.95, tangle: 1, edge: 0.12, punch: 0.4, blur: 1.1 },
    songs: lists.alt,
  },
  {
    id: "rock",
    name: "Rock",
    shell: { clear: false, plastic: "#17171a", print: "#d8b465", stripe: "#d8b465", hub: "#f0ece2" },
    light: ["#ff5200", "#ffab2e"],
    bpm: 116,
    wave: { gap: 25, drift: 7, swell: 66, length: 560, speed: 1.15, stagger: 0.3, tangle: 0.15, edge: 0.2, punch: 0.65, blur: 1.2 },
    songs: lists.rock,
  },
  {
    id: "study",
    name: "Study/Vibe",
    shell: { clear: true, plastic: "#4a63d8", print: "#dcebff", stripe: "#35cdea", hub: "#eef4ff" },
    light: ["#5a26ff", "#00c8ff"],
    bpm: 96,
    wave: { gap: 27, drift: 24, swell: 36, length: 860, speed: 0.6, stagger: 0.16, tangle: 0, edge: 0, punch: 0.12, blur: 1.5 },
    songs: lists.study,
  },
  {
    id: "roadtrip",
    name: "Road Trip",
    shell: { clear: false, plastic: "#d9bf8c", print: "#4d2413", stripe: "#e2602a", hub: "#fbf3e0" },
    light: ["#ff3a3a", "#ffa01f"],
    bpm: 118,
    wave: { gap: 24, drift: 6, swell: 38, length: 620, speed: 2.1, stagger: 0.12, tangle: 0, edge: 0, punch: 0.4, blur: 1.3 },
    songs: lists.roadtrip,
  },
];

export const tapeById = (id: string | undefined) => TAPES.find((tape) => tape.id === id) ?? TAPES[0]!;
