import { BANDS } from "./envelope";

/** Edges of the seven bands, from bass to treble, in hertz (from Bandwave). */
export const BAND_EDGES = [30, 90, 220, 500, 1100, 2500, 6000, 16000] as const;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/**
 * Loudness of each band from an analyser's decibels, as 0 to 1. `volume` (0 to 1) is the player's
 * own slider: its effect is undone, so the wave is as lively at low volume as at full.
 */
export function bandLevels(out: Float32Array, bins: ArrayLike<number>, binWidth: number, volume: number) {
  const lift = Math.min(30, -20 * Math.log10(Math.max(0.001, volume)));
  for (let band = 0; band < BANDS; band += 1) {
    const from = Math.max(1, Math.floor(BAND_EDGES[band]! / binWidth));
    const to = Math.max(from + 1, Math.ceil(BAND_EDGES[band + 1]! / binWidth));
    let power = 0;
    for (let i = from; i < to && i < bins.length; i += 1) power += 10 ** (bins[i]! / 10);
    const db = 10 * Math.log10(power + 1e-12);
    // Real silence stays silent however low the slider is.
    out[band] = db < -85 ? 0 : clamp01((db + lift + 55) / 45);
  }
  return out;
}

/**
 * Learns what the current music is usually like, band by band, and reports how far above that it
 * is now. Quiet songs still move, and loud, compressed ones aren't stuck at full. It settles in a
 * few seconds and then follows slowly.
 */
export class Profile {
  private mean = [0.8, 0.76, 0.66, 0.56, 0.46, 0.36, 0.26];
  private spread = new Array<number>(BANDS).fill(0.08);
  private heard = 0;

  relative(levels: Float32Array, seconds: number) {
    if (levels.some((level) => level > 0.02)) this.heard += seconds;
    const rate = 1 - Math.exp(-seconds / Math.min(20, 0.8 + this.heard));
    for (let i = 0; i < BANDS; i += 1) {
      const level = levels[i]!;
      if (level < 0.02) {
        levels[i] = 0;
        continue;
      }
      this.mean[i]! += (level - this.mean[i]!) * rate;
      this.spread[i]! += (Math.abs(level - this.mean[i]!) - this.spread[i]!) * rate;
      levels[i] = clamp01(0.45 + (level - this.mean[i]!) / (3.2 * Math.max(0.035, this.spread[i]!)));
    }
    return levels;
  }
}

export type Live = {
  /** Fills `out` and says whether there is anything to hear. */
  read(out: Float32Array, seconds: number, volume: number): boolean;
  stop(): void;
};

type AgentData = { mobile: boolean };

/** Only Chrome, Edge and their relatives on a computer can share a tab's sound. */
export function canListen() {
  const agent = (navigator as Navigator & { userAgentData?: AgentData }).userAgentData;
  return Boolean(agent && !agent.mobile && typeof navigator.mediaDevices?.getDisplayMedia === "function");
}

/**
 * Listens to this tab through the browser's share prompt. The sound only reaches an analyser: it
 * isn't played again, recorded or sent anywhere. Returns null if no sound was shared.
 */
export async function listen(onEnd: () => void): Promise<Live | null> {
  const options = {
    // A picture has to be shared along with the sound. This one is tiny and never used.
    video: { frameRate: 1, width: { max: 160 }, height: { max: 90 } },
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    preferCurrentTab: true,
    selfBrowserSurface: "include",
  };
  const stream = await navigator.mediaDevices.getDisplayMedia(options as DisplayMediaStreamOptions);
  const [track] = stream.getAudioTracks();
  if (!track) {
    for (const each of stream.getTracks()) each.stop();
    return null;
  }

  const context = new AudioContext({ latencyHint: "interactive" });
  const analyser = context.createAnalyser();
  analyser.fftSize = 2048;
  analyser.smoothingTimeConstant = 0.35;
  // Kept in a variable, or the browser may clear it away and the sound would stop arriving.
  const source = context.createMediaStreamSource(new MediaStream([track]));
  source.connect(analyser);
  await context.resume();

  const bins = new Float32Array(analyser.frequencyBinCount);
  const profile = new Profile();
  let quiet = 0;
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    source.disconnect();
    for (const each of stream.getTracks()) each.stop();
    void context.close();
    onEnd();
  };
  for (const each of stream.getTracks()) each.addEventListener("ended", stop);

  return {
    stop,
    read(out, seconds, volume) {
      analyser.getFloatFrequencyData(bins);
      bandLevels(out, bins, context.sampleRate / analyser.fftSize, volume);
      quiet = out.some((level) => level > 0.02) ? 0 : quiet + seconds;
      profile.relative(out, seconds);
      return quiet < 2;
    },
  };
}
