import { BANDS } from "./envelope";

export function seedFrom(text: string) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return (hash >>> 0) / 4294967296;
}

const hit = (beats: number, every: number, offset: number, decay: number) => {
  const since = (((beats - offset) % every) + every) % every;
  return Math.exp(-since * decay);
};

/**
 * Band levels for a song we can't hear: a kick, a backbeat and a hi-hat at its tempo, over a slow
 * rise and fall. `punch` (0 to 1) shifts the weight from the slow part to the beat.
 */
export function tempoLevels(out: Float32Array, seconds: number, bpm: number, seed: number, punch: number) {
  const beats = (seconds * bpm) / 60;
  const phase = seed * 100;
  // Sections of about eight bars, so a song isn't the same from start to finish.
  const section = 0.75 + 0.25 * Math.sin((beats / 32) * Math.PI * 2 + phase);
  const kick = hit(beats, 2, 0, 3.2);
  const snare = hit(beats, 2, 1, 4);
  const hat = hit(beats, 0.5, 0, 5);
  const drums = [kick, kick * 0.85, snare * 0.5 + kick * 0.3, snare * 0.8, snare, hat * 0.7 + snare * 0.3, hat];
  for (let i = 0; i < BANDS; i += 1) {
    const slow = 0.5 + 0.5 * Math.sin(beats * (0.21 + i * 0.053) + phase + i * 1.3);
    out[i] = section * (punch * drums[i]! + (1 - punch) * slow);
  }
  return out;
}
