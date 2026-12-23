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

/** Seven bands out of the six AcousticBrainz measures, as gentle weights around 1. */
function weight(bands: number[] | null, band: number) {
  if (!bands?.length) return 1;
  const average = bands.reduce((sum, value) => sum + value, 0) / bands.length || 1;
  const here = bands[Math.min(bands.length - 1, Math.round((band * (bands.length - 1)) / (BANDS - 1)))]!;
  return Math.min(1.25, Math.max(0.7, 0.75 + (0.25 * here) / average));
}

/**
 * Band levels for a song we can't hear: a kick, a backbeat and a hi-hat, over a slow rise and
 * fall. `beats` is how many beats have passed: counted from the song's real beats where they are
 * known, otherwise from its tempo. `punch` (0 to 1) shifts the weight from the slow part to the beat.
 */
export function tempoLevels(out: Float32Array, beats: number, seed: number, punch: number, bands: number[] | null = null) {
  const phase = seed * 100;
  // Sections of eight bars, and a lift every other bar, so a song isn't the same all through.
  const section = 0.7 + 0.2 * Math.sin((beats / 32) * Math.PI * 2 + phase) + 0.1 * Math.sin((beats / 8) * Math.PI * 2);
  const kick = hit(beats, 2, 0, 3.2);
  const snare = hit(beats, 2, 1, 4);
  const hat = hit(beats, 0.5, 0, 5);
  const drums = [kick + snare * 0.45, kick * 0.85 + snare * 0.45, snare * 0.5 + kick * 0.3, snare * 0.8, snare, hat * 0.7 + snare * 0.3, hat];
  for (let i = 0; i < BANDS; i += 1) {
    const slow = 0.5 + 0.5 * Math.sin(beats * (0.21 + i * 0.053) + phase + i * 1.3);
    const level = section * (punch * drums[i]! + (1 - punch) * slow) * weight(bands, i);
    out[i] = Math.min(1, Math.max(0, level));
  }
  return out;
}
