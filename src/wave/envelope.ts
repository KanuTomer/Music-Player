// Ported from Bandwave's ui/reactive.hpp: turns seven band levels into calm movement.
export const BANDS = 7;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** Quick to rise and slow to fall, so the lines breathe rather than flash. */
class Envelope {
  value = 0;
  private average = 0;

  step(level: number, seconds: number, punch: number) {
    const ticks = Math.max(0, seconds) * 30;
    this.average += (level - this.average) * (1 - 0.98 ** ticks);
    const target = clamp(0.35 * level + 1.6 * Math.max(0, level - this.average), 0, 1);
    // Punchy tapes jump up and drop back faster.
    const keep = target > this.value ? 0.75 - 0.4 * punch : 0.96 - 0.12 * punch;
    this.value += (target - this.value) * (1 - keep ** ticks);
    return this.value;
  }
}

export class Reactive {
  readonly pulse = new Float32Array(BANDS);
  energy = 0;
  private envelopes = Array.from({ length: BANDS }, () => new Envelope());

  step(levels: ArrayLike<number>, seconds: number, punch: number) {
    let sum = 0;
    for (let i = 0; i < BANDS; i += 1) {
      this.pulse[i] = this.envelopes[i]!.step(levels[i] ?? 0, seconds, punch);
      sum += this.pulse[i]!;
    }
    this.energy = sum / BANDS;
  }
}
