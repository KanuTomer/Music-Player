// Turns the sound of a song into how its seven bands move, 30 times a second.
// The bands are the ones src/wave/live.ts listens to.

export const RATE = 30;
export const EDGES = [30, 90, 220, 500, 1100, 2500, 6000, 16000];
const BANDS = EDGES.length - 1;
const SIZE = 2048;

const clamp01 = (value) => Math.min(1, Math.max(0, value));

const WINDOW = Float64Array.from({ length: SIZE }, (_, i) => 0.42 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE) + 0.08 * Math.cos((4 * Math.PI * i) / SIZE));
const REVERSED = Uint16Array.from({ length: SIZE }, (_, i) => Number.parseInt(i.toString(2).padStart(11, "0").split("").reverse().join(""), 2));
const COS = Float64Array.from({ length: SIZE / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / SIZE));
const SIN = Float64Array.from({ length: SIZE / 2 }, (_, i) => Math.sin((2 * Math.PI * i) / SIZE));

function transform(re, im) {
  for (let size = 2; size <= SIZE; size *= 2) {
    const half = size / 2;
    const stride = SIZE / size;
    for (let start = 0; start < SIZE; start += size)
      for (let k = 0; k < half; k += 1) {
        const a = start + k;
        const b = a + half;
        const c = COS[k * stride];
        const s = SIN[k * stride];
        const x = re[b] * c + im[b] * s;
        const y = im[b] * c - re[b] * s;
        re[b] = re[a] - x;
        im[b] = im[a] - y;
        re[a] += x;
        im[a] += y;
      }
  }
}

/** Loudness of each band as 0 to 1 over 45 decibels, one row of seven per frame. */
export function measure(samples, sampleRate) {
  const frames = Math.floor((samples.length / sampleRate) * RATE);
  const out = new Float32Array(frames * BANDS);
  const re = new Float64Array(SIZE);
  const im = new Float64Array(SIZE);
  const bins = EDGES.map((hertz) => Math.max(1, Math.round((hertz / sampleRate) * SIZE)));
  for (let frame = 0; frame < frames; frame += 1) {
    const from = Math.round((frame / RATE) * sampleRate) - SIZE / 2;
    for (let i = 0; i < SIZE; i += 1) re[REVERSED[i]] = (samples[from + i] ?? 0) * WINDOW[i];
    im.fill(0);
    transform(re, im);
    for (let band = 0; band < BANDS; band += 1) {
      let power = 0;
      for (let bin = bins[band]; bin < Math.max(bins[band] + 1, bins[band + 1]); bin += 1) power += re[bin] ** 2 + im[bin] ** 2;
      const db = 10 * Math.log10(power / SIZE ** 2 + 1e-12);
      out[frame * BANDS + band] = clamp01((db + 55) / 45);
    }
  }
  return out;
}

/**
 * What the wave should do: how far each band is above what is usual around that moment, so beats
 * stand out in quiet and loud music alike, made smaller in the quiet parts of the song.
 */
export function movement(levels) {
  const frames = levels.length / BANDS;
  const out = new Float32Array(levels.length);
  const reach = RATE * 6;
  const loudness = new Float64Array(frames);
  for (let i = 0; i < levels.length; i += 1) loudness[Math.floor(i / BANDS)] += levels[i] / BANDS;
  const around = average(loudness, RATE * 2);
  const loud = [...around].sort((a, b) => a - b)[Math.floor(frames * 0.85)] || 1;
  for (let band = 0; band < BANDS; band += 1) {
    const line = Float64Array.from({ length: frames }, (_, i) => levels[i * BANDS + band]);
    const mean = average(line, reach);
    const spread = average(line.map((value, i) => Math.abs(value - mean[i])), reach);
    for (let i = 0; i < frames; i += 1) {
      if (line[i] < 0.02) continue;
      const part = clamp01(0.45 + (line[i] - mean[i]) / (3.2 * Math.max(0.03, spread[i])));
      const section = Math.min(1.1, Math.max(0.35, 1 + 2.2 * (around[i] - loud)));
      out[i * BANDS + band] = clamp01(part * section);
    }
  }
  return out;
}

function average(values, reach) {
  const sums = new Float64Array(values.length + 1);
  for (let i = 0; i < values.length; i += 1) sums[i + 1] = sums[i] + values[i];
  return values.map((_, i) => {
    const from = Math.max(0, i - reach);
    const to = Math.min(values.length, i + reach + 1);
    return (sums[to] - sums[from]) / (to - from);
  });
}

/** Sixteen steps per value, two values to a byte: about 25 KB for a four-minute song. */
export function pack(values) {
  const out = new Uint8Array(Math.ceil(values.length / 2));
  values.forEach((value, i) => {
    out[i >> 1] |= Math.round(value * 15) << (i % 2 ? 0 : 4);
  });
  return out;
}
