import { describe, expect, it } from "vitest";
import { EMPTY, FULL, ReelMotion, fitText, reelAngles, tapeRadii } from "../src/cassette/reels";
import { Clock } from "../src/player/clock";
import { advance, afterFailure, goBack, makeQueue, restoreQueue, sideOf } from "../src/player/queue";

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

describe("a side of the tape", () => {
  const seconds = [600, 500, 400, 700, 300, 900];
  const order = [2, 0, 5, 1, 4, 3];
  it("holds songs until the half hour is passed", () => {
    expect(sideOf({ order, at: 0 }, seconds, 0, 1800)).toEqual([2, 0, 5]);
    expect(sideOf({ order, at: 3 }, seconds, 0, 1800)).toEqual([1, 4, 3]);
  });
  it("stays the same while it plays, whatever was skipped", () => {
    expect(sideOf({ order, at: 1 }, seconds, 400, 1800)).toEqual([2, 0, 5]);
    expect(sideOf({ order, at: 2 }, seconds, 1000, 1800)).toEqual([2, 0, 5]);
  });
  it("still shows the current song when the side is all but used up, or the tape is empty", () => {
    expect(sideOf({ order, at: 0 }, seconds, 1799, 1800)).toContain(2);
    expect(sideOf({ order: [], at: 0 }, [], 0, 1800)).toEqual([]);
  });
  it("restores a saved order only if it fits", () => {
    expect(restoreQueue({ order: [1, 2, 0], at: 1 }, 3, 2)).toEqual({ order: [1, 2, 0], at: 1 });
    for (const bad of [undefined, null, { order: [1, 2], at: 1 }, { order: [1, 2, 2], at: 1 }, { order: [1, 2, 7], at: 1 }, { order: [2, 1, 0], at: 1 }]) expect(restoreQueue(bad, 3, 2)).toBeUndefined();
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
  it("coasts to a stop and eases back up, with no jolt and no turning back", () => {
    const reels = new ReelMotion(60, 200);
    let target = 60;
    let speed = 0;
    const run = (seconds: number, moving: boolean) => {
      for (let i = 0; i < seconds * 120; i += 1) {
        if (moving) target += 1 / 120;
        const before = reels.right;
        reels.step(target, 200, moving, 1 / 120);
        const next = (before - reels.right) * 120;
        expect(next).toBeGreaterThan(-0.5);
        expect(Math.abs(next - speed)).toBeLessThan(8);
        speed = next;
      }
      return speed;
    };
    expect(run(2, true)).toBeGreaterThan(70);
    expect(run(0.1, false)).toBeGreaterThan(40);
    expect(run(1.5, false)).toBeLessThan(0.5);
    expect(run(2, true)).toBeGreaterThan(70);
    expect(Math.abs(reels.seconds - target)).toBeLessThan(0.1);
  });
  it("winds to a new place without overshooting, and carries on smoothly into another song", () => {
    const reels = new ReelMotion(150, 200);
    for (let i = 0; i < 240; i += 1) {
      reels.step(0, 200, false, 1 / 120);
      expect(reels.seconds).toBeGreaterThanOrEqual(0);
    }
    expect(reels.seconds).toBeLessThan(0.5);
    const other = new ReelMotion(100, 200);
    const before = other.right;
    other.step(0, 300, false, 0.008);
    expect(Math.abs(other.right - before)).toBeLessThan(10);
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
