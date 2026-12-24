import { describe, expect, it } from "vitest";
import { TAPES } from "../src/data/tapes";
import { BANDS, Reactive } from "../src/wave/envelope";
import type { WaveCharacter } from "../src/data/tapes";
import { LINES, columnAt, lineAt, look, type Motion, type Stage } from "../src/wave/shape";
import { tempoLevels } from "../src/wave/tempo";

const stage: Stage = { x: 180, y: 400, reach: 730, width: 1920, height: 900, scale: 1 };
const heightOf = (line: number, along: number, wave: WaveCharacter, motion: Motion) => lineAt(line, columnAt(along, stage, wave, motion), stage, wave.form, motion.fan);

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
  it.each(TAPES.map((tape) => [tape.name, tape] as const))("%s: lights all of the page, not a band across it", (_, { wave }) => {
    const seen = new Set<number>();
    for (let travel = 0; travel < 12; travel += 1.7)
      for (let line = 0; line < LINES; line += 1) {
        const [bright, soft] = look(line, wave.form);
        expect(bright > 0 && bright <= 1 && soft >= 0 && soft <= 1).toBe(true);
        for (let x = 1500; x < 1920; x += 40) seen.add(Math.floor(heightOf(line, x, wave, { drift: travel, travel, fan: 1, stir: 1, pulse: new Float32Array(BANDS).fill(0.3) }) / 90));
      }
    for (let tenth = 1; tenth < 9; tenth += 1) expect(seen).toContain(tenth);
  });
  it("moves both sides of the screen with the bass", () => {
    const { wave } = TAPES.find((tape) => tape.id === "rock")!;
    const reach = (along: number, bass: number) => {
      const pulse = new Float32Array(BANDS);
      pulse[0] = pulse[1] = bass;
      const heights = Array.from({ length: 60 }, (_, i) => heightOf(20, along, wave, { drift: 0, travel: i * 0.1, fan: 1, stir: 1, pulse }));
      return Math.max(...heights) - Math.min(...heights);
    };
    for (const along of [600, 1860]) expect(reach(along, 1)).toBeGreaterThan(reach(along, 0) * 1.4);
  });
  it("gives every tape its own kind of motion", () => {
    expect(new Set(TAPES.map((tape) => tape.wave.form)).size).toBe(TAPES.length);
  });
  it("shoots Punk's light out in straight lines, and only sound breaks them", () => {
    const { wave } = TAPES.find((tape) => tape.id === "punk")!;
    const bends = (loud: number) => {
      const motion = { drift: 3, travel: 5, fan: 1, stir: 1, pulse: new Float32Array(BANDS).fill(loud) };
      let bends = 0;
      for (let x = 300; x < 580; x += 10) {
        const [a, b, c] = [x, x + 10, x + 20].map((along) => heightOf(24, along, wave, motion)) as [number, number, number];
        if (Math.abs(a - 2 * b + c) > 0.5) bends += 1;
      }
      return bends;
    };
    expect(bends(0)).toBe(0);
    expect(bends(0.8)).toBeGreaterThan(0);
  });
  it.each(TAPES.map((tape) => [tape.name, tape] as const))("%s: gathers at the head and fans out from there", (_, { wave }) => {
    const motion = { drift: 3, travel: 5, fan: 1, stir: 1, pulse: new Float32Array(BANDS).fill(0.4) };
    const at = (along: number) => Array.from({ length: LINES }, (_, line) => heightOf(line, along, wave, motion));
    const spread = (ys: number[]) => Math.max(...ys) - Math.min(...ys);
    expect(spread(at(180))).toBeLessThan(8);
    expect(Math.max(...[1200, 1500, 1800].map((along) => spread(at(along))))).toBeGreaterThan(400);
    // No jumps along a line.
    for (let line = 0; line < LINES; line += 1)
      for (let x = 180; x < 1920; x += 10)
        expect(Math.abs(heightOf(line, x + 10, wave, motion) - heightOf(line, x, wave, motion))).toBeLessThan(48);
  });
});
