/**
 * YouTube reports its time a few times a second. This runs smoothly between reports, steering
 * gently towards them, and jumps only when the song really has jumped.
 */
export class Clock {
  private value = 0;
  private at = 0;

  set(seconds: number, now: number) {
    this.value = seconds;
    this.at = now;
    return seconds;
  }

  read(reported: number, now: number) {
    const passed = Math.max(0, now - this.at) / 1000;
    const expected = this.value + passed;
    const gap = reported - expected;
    // A long pause between reads, such as a hidden tab, also means starting afresh.
    if (Math.abs(gap) > 0.75 || passed > 1) return this.set(reported, now);
    return this.set(Math.max(this.value, expected + gap * Math.min(1, passed * 1.5)), now);
  }
}
