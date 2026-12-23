import { describe, expect, it } from "vitest";
import { EMPTY, FULL, fitText, reelAngles, tapeRadii } from "../src/cassette/reels";
import { Clock } from "../src/player/clock";
import { advance, afterFailure, goBack, makeQueue } from "../src/player/queue";

describe("queue", () => {
  it("plays every song once per round and never repeats across rounds", () => {
    for (let run = 0; run < 200; run += 1) {
      let queue = makeQueue(7);
      let last = -1;
      for (let round = 0; round < 3; round += 1) {
        const played = [];
        for (let i = 0; i < 7; i += 1) {
          const song = queue.order[queue.at]!;
          expect(song).not.toBe(last);
          played.push(song);
          last = song;
          queue = advance(queue);
        }
        expect(new Set(played).size).toBe(7);
      }
    }
  });
  it("starts from a chosen song and goes back no further than the first", () => {
    expect(makeQueue(5, 3).order[0]).toBe(3);
    expect(goBack(makeQueue(3)).at).toBe(0);
  });
  it("handles tapes with one song or none", () => {
    expect(advance(makeQueue(1)).order).toEqual([0]);
    expect(advance(makeQueue(0)).order).toEqual([]);
  });
  it("tries the backup, then skips, then gives up", () => {
    expect(afterFailure(true, false, 0)).toBe("backup");
    expect(afterFailure(true, true, 1)).toBe("skip");
    expect(afterFailure(false, false, 4)).toBe("skip");
    expect(afterFailure(false, false, 5)).toBe("stop");
  });
});

describe("cassette", () => {
  it("moves the tape from the left reel to the right without losing any", () => {
    expect(tapeRadii(0)).toEqual({ left: FULL, right: EMPTY });
    expect(tapeRadii(1)).toEqual({ left: EMPTY, right: FULL });
    expect(tapeRadii(Number.NaN).left).toBe(FULL);
    const { left, right } = tapeRadii(0.37);
    expect(left ** 2 + right ** 2).toBeCloseTo(FULL ** 2 + EMPTY ** 2);
  });
  it("turns both reels the same way with the tape, faster when emptier, and back when rewound", () => {
    const at = (seconds: number) => reelAngles(seconds / 200, 200);
    const speed = (side: "left" | "right", seconds: number) => at(seconds + 1)[side] - at(seconds)[side];
    for (const seconds of [0, 50, 100, 150, 198]) for (const side of ["left", "right"] as const) expect(speed(side, seconds)).toBeLessThan(-40);
    expect(speed("right", 0)).toBeCloseTo(-360 / 3.2, 0);
    expect(speed("left", 0)).toBeGreaterThan(speed("right", 0));
    expect(at(20).right).toBeGreaterThan(at(90).right);
  });
  it("fits long titles", () => {
    const long = fitText("x".repeat(90), 770, 56, 27, 0.6);
    expect(long.shown.endsWith("…")).toBe(true);
    expect(long.shown.length * long.size * 0.6).toBeLessThanOrEqual(771);
    expect(fitText("Soon", 770, 56, 27, 0.6)).toEqual({ shown: "Soon", size: 56 });
  });
});

describe("clock", () => {
  it("runs smoothly between YouTube's reports, never backwards, and follows real jumps", () => {
    const clock = new Clock();
    clock.set(10, 0);
    let before = 10;
    for (let ms = 16; ms < 4000; ms += 16) {
      const now = clock.read(10 + Math.floor(ms / 250) * 0.25, ms);
      expect(now - before).toBeGreaterThanOrEqual(0);
      expect(now - before).toBeLessThan(0.03);
      expect(Math.abs(now - (10 + ms / 1000))).toBeLessThan(0.3);
      before = now;
    }
    expect(clock.read(90, 4016)).toBe(90);
    expect(clock.read(2, 4032)).toBe(2);
  });
});
