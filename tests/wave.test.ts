import { describe, expect, it } from "vitest";
import { TAPES } from "../src/data/tapes";
import { BANDS, Reactive } from "../src/wave/envelope";
import { Profile, bandLevels } from "../src/wave/live";
import { LINES, edgeFade, lineAt, taper, type Deck } from "../src/wave/shape";
import { tempoLevels } from "../src/wave/tempo";

const deck: Deck = { from: 700, to: 1200, mouth: 500, centre: 400, reach: 500, length: 1920, scale: 1, span: 900 };

describe("wave", () => {
  it("keeps tempo levels in range and louder on the beat for punchy tapes", () => {
    const out = new Float32Array(BANDS);
    for (let t = 0; t < 60; t += 0.013) for (const level of tempoLevels(out, t * 2, 0.4, 0.9)) expect(level >= 0 && level <= 1).toBe(true);
    const onBeat = tempoLevels(out, 16, 0.4, 1)[0]!;
    const offBeat = tempoLevels(out, 16.9, 0.4, 1)[0]!;
    expect(onBeat).toBeGreaterThan(offBeat * 2);
  });
  it("moves the same at any frame rate and settles in silence", () => {
    const run = (fps: number) => {
      const reactive = new Reactive();
      for (let i = 0; i < fps; i += 1) reactive.step(new Array(BANDS).fill(0.7), 1 / fps, 0.3);
      return reactive;
    };
    expect(run(30).energy).toBeCloseTo(run(144).energy, 1);
    const reactive = run(60);
    for (let i = 0; i < 600; i += 1) reactive.step(new Array(BANDS).fill(0), 1 / 60, 0.3);
    expect(reactive.energy).toBeLessThan(0.01);
  });
  it("fades to black at the outermost lines and the sides of the screen, without steps", () => {
    expect(taper((LINES - 1) / 2)).toBe(1);
    expect(taper(0)).toBeCloseTo(0);
    expect([edgeFade(0, 900), edgeFade(900, 900), edgeFade(-20, 900)]).toEqual([0, 0, 0]);
    for (let line = 1; line < LINES; line += 1) expect(Math.abs(taper(line) - taper(line - 1))).toBeLessThan(0.1);
  });
  it("hears bass as bass, ignores the volume slider and stays still in silence", () => {
    const width = 48000 / 2048;
    const tone = (hertz: number, db: number) => Array.from({ length: 1024 }, (_, i) => (i === Math.round(hertz / width) ? db : -140));
    const read = (bins: number[], volume = 1) => [...bandLevels(new Float32Array(BANDS), bins, width, volume)];
    const loudest = (levels: number[]) => levels.indexOf(Math.max(...levels));
    expect([60, 150, 350, 800, 1800, 4000, 10000].map((hertz) => loudest(read(tone(hertz, -20))))).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(read(tone(60, -34), 0.2)[0]).toBeCloseTo(read(tone(60, -20))[0]!, 1);
    expect(read(tone(60, -120), 0.01)).toEqual(new Array(BANDS).fill(0));
    expect([...new Profile().relative(new Float32Array(BANDS), 0.016)]).toEqual(new Array(BANDS).fill(0));
  });
  it("makes beats stand out in both quiet and loud music", () => {
    for (const base of [0.15, 0.7]) {
      const profile = new Profile();
      const at = (level: number) => profile.relative(new Float32Array(BANDS).fill(level), 1 / 60)[0]!;
      let on = 0;
      let off = 0;
      for (let i = 0; i < 600; i += 1) if (i % 30 < 5) on = at(base + 0.2);
        else off = at(base);
      expect(on).toBeGreaterThan(off + 0.3);
    }
  });
  it("moves both sides of the screen with the bass", () => {
    const { wave } = TAPES.find((tape) => tape.id === "rock")!;
    const reach = (along: number, bass: number) => {
      const pulse = new Float32Array(BANDS);
      pulse[0] = pulse[1] = bass;
      const heights = Array.from({ length: 60 }, (_, i) => lineAt(20, along, deck, wave, { drift: 0, travel: i * 0.1, fan: 1, stir: 1, pulse }));
      return Math.max(...heights) - Math.min(...heights);
    };
    for (const along of [60, 1860]) expect(reach(along, 1)).toBeGreaterThan(reach(along, 0) * 1.4);
  });
  it("gives every tape its own kind of motion", () => {
    expect(new Set(TAPES.map((tape) => tape.wave.form)).size).toBe(TAPES.length);
  });
  it.each(TAPES.map((tape) => [tape.name, tape] as const))("%s: gathers in the cassette and fans out beyond it", (_, { wave }) => {
    const motion = { drift: 3, travel: 5, fan: 1, stir: 1, pulse: new Float32Array(BANDS).fill(0.4) };
    const at = (along: number) => Array.from({ length: LINES }, (_, line) => lineAt(line, along, deck, wave, motion));
    const spread = (ys: number[]) => Math.max(...ys) - Math.min(...ys);
    expect(spread(at(950))).toBeLessThan(8);
    expect(Math.max(...[0, 100, 200, 300].map((along) => spread(at(along))))).toBeGreaterThan(400);
    // No jumps along a line.
    for (let line = 0; line < LINES; line += 1)
      for (let x = 0; x < 1920; x += 10)
        expect(Math.abs(lineAt(line, x + 10, deck, wave, motion) - lineAt(line, x, deck, wave, motion))).toBeLessThan(48);
  });
});
