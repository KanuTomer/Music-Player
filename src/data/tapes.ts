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
  levels?: boolean; // its real movement is in public/levels
  beats?: boolean; // its real beats are in public/beats
};

/**
 * The kind of motion a tape has. Each is drawn by its own function in wave/shape.ts.
 * tangle: every line wanders and crosses the rest. curtain: lines bunch and open like an aurora.
 * shock: jagged bursts shot outwards on the beat. surf: big, steep waves. ribbon: one wide sheet
 * that slowly turns over. hills: layers that pass at different speeds, as from a moving car.
 */
export type WaveForm = "tangle" | "curtain" | "shock" | "surf" | "ribbon" | "hills";

/** Lengths are in CSS pixels on a 900 px tall screen. */
export type WaveCharacter = {
  form: WaveForm;
  gap: number; // most space between lines when fully fanned out
  drift: number; // height of the slow sway that never stops
  swell: number; // height the music adds
  length: number; // wavelength
  speed: number; // how fast it travels at 100 BPM
  punch: number; // share of the movement that lands on the beat
  blur: number; // softness of the outer lines
};

/** One maker's range: every cassette shares a layout and differs only in these. */
export type Shell = {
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
    shell: { plastic: "#c67a92", print: "#2b0e1a", stripe: "#e0506f", hub: "#f2efe8" },
    light: ["#ff2a7f", "#a32bff"],
    bpm: 108,
    wave: { form: "curtain", gap: 27, drift: 26, swell: 30, length: 820, speed: 0.6, punch: 0.15, blur: 2.4 },
    songs: lists.shoegaze,
  },
  {
    id: "punk",
    name: "Punk",
    shell: { plastic: "#d6d2c6", print: "#18181a", stripe: "#cf312b", hub: "#f2efe8" },
    light: ["#ff0f2f", "#ff5a14"],
    bpm: 126,
    wave: { form: "shock", gap: 22, drift: 3, swell: 74, length: 330, speed: 1.9, punch: 0.9, blur: 0.5 },
    songs: lists.punk,
  },
  {
    id: "alt",
    name: "Alt/Indie Rock",
    shell: { plastic: "#75828d", print: "#0f151a", stripe: "#4a80cf", hub: "#f2efe8" },
    light: ["#2f7dff", "#8fe3ff"],
    bpm: 112,
    wave: { form: "tangle", gap: 24, drift: 13, swell: 34, length: 430, speed: 1.2, punch: 0.4, blur: 1.1 },
    songs: lists.alt,
  },
  {
    id: "rock",
    name: "Rock",
    shell: { plastic: "#1f1e20", print: "#cfae68", stripe: "#c4964a", hub: "#e9e5da" },
    light: ["#ff5200", "#ffab2e"],
    bpm: 116,
    wave: { form: "surf", gap: 25, drift: 10, swell: 86, length: 440, speed: 1.15, punch: 0.65, blur: 1.2 },
    songs: lists.rock,
  },
  {
    id: "study",
    name: "Study/Vibe",
    shell: { plastic: "#35478e", print: "#e2e8f6", stripe: "#48b0c9", hub: "#f2efe8" },
    light: ["#5a26ff", "#00c8ff"],
    bpm: 96,
    wave: { form: "ribbon", gap: 27, drift: 16, swell: 16, length: 1050, speed: 0.5, punch: 0.12, blur: 1.5 },
    songs: lists.study,
  },
  {
    id: "roadtrip",
    name: "Road Trip",
    shell: { plastic: "#c5a26a", print: "#3a1f12", stripe: "#cf6433", hub: "#f2efe8" },
    light: ["#ff3a3a", "#ffa01f"],
    bpm: 118,
    wave: { form: "hills", gap: 24, drift: 6, swell: 62, length: 520, speed: 1.3, punch: 0.3, blur: 1.3 },
    songs: lists.roadtrip,
  },
];

export const tapeById = (id: string | undefined) => TAPES.find((tape) => tape.id === id) ?? TAPES[0]!;
