import { describe, expect, it } from "vitest";
import { SHAPE, hang, layOut, TALL_FOOT } from "../src/layout";
import { wayOf } from "../src/way";

const SCREENS = [
  [3440, 1300],
  [2560, 1440],
  [1920, 1000],
  [1440, 860],
  [1366, 633],
  [1280, 680],
  [1280, 580],
  [1024, 768],
  [768, 1024],
  [430, 932],
  [390, 844],
  [375, 667],
  [844, 390],
  [667, 375],
] as const;

describe.each(SCREENS)("on a %i x %i screen", (w, h) => {
  const layout = layOut(w, h);
  it("keeps the tape's round on the page, the head clear of its corners and the whole cassette in view", () => {
    expect(layout.path).not.toMatch(/NaN|undefined/);
    const { kind, top, left, right, foot, head, bend, cassette, turns } = layout;
    expect(top).toBeGreaterThan(20);
    expect(left).toBeGreaterThan(0);
    expect(right).toBeLessThan(w);
    const half = kind === "wide" ? 39 : 24; // of the head
    if (kind === "tall") {
      expect(head.y).toBe(top);
      expect(head.x - half).toBeGreaterThan(left + 2 * bend);
    } else {
      expect(head.x).toBe(left);
      expect(head.y - half).toBeGreaterThanOrEqual(top + 2 * bend);
      expect(head.y + half).toBeLessThanOrEqual(foot - bend * (kind === "wide" ? 1.76 : 1));
    }
    expect(cassette.x).toBeGreaterThan(left);
    expect(cassette.x + cassette.width).toBeLessThan(w + 1);
    expect(cassette.y + cassette.width * SHAPE).toBeLessThan(kind === "tall" ? h - TALL_FOOT + 6 : h);
    if (kind === "wide") expect(foot).toBeLessThan(h * 0.839 - 86 * layout.size); // where the controls begin
    // There is flat tape to see between the cassette and the corners on both sides.
    expect(turns[0].flat[1]).toBeGreaterThan(top + bend);
    expect(turns[0].flat[1]).toBeLessThan(turns[0].shell[1]);
    expect(turns[1].flat[0]).toBeGreaterThan(left + bend);
    expect(turns[1].flat[0]).toBeLessThan(turns[1].shell[0]);
  });
  it("brings the tape out of the top of the cassette and back in at its side", () => {
    const { cassette, right, foot, turns } = layout;
    expect(turns[0].shell[0]).toBeCloseTo(right);
    expect(turns[0].shell[0]).toBeLessThan(cassette.x + cassette.width);
    expect(Math.abs(turns[0].shell[1] - cassette.y)).toBeLessThan(cassette.width * 0.04);
    expect(turns[1].shell[1]).toBe(foot);
    expect(Math.abs(turns[1].shell[0] - cassette.x)).toBeLessThan(cassette.width * 0.04);
  });
  it.each([1, 1.25, 1.75, 2])("joins the flat tape to its ends on a whole pixel, at %f pixels to one", (ratio) => {
    const [leaving, returning] = layOut(w, h, ratio).turns;
    for (const place of [leaving.flat[1], returning.flat[0]]) expect(Math.abs(place * ratio - Math.round(place * ratio))).toBeLessThan(1e-6);
  });
  it("measures the tape's way without a gap, from one end of the flat tape to the other", () => {
    const { length, at, between } = wayOf(layout);
    let [x, y] = at(0);
    expect([x, y]).toEqual(layout.turns[0].flat);
    for (let s = 1; s <= length; s += 1) {
      const [nextX, nextY] = at(s);
      const step = Math.hypot(nextX - x, nextY - y);
      expect(step).toBeGreaterThan(0.95);
      expect(step).toBeLessThan(1.001);
      [x, y] = [nextX, nextY];
    }
    const [endX, endY] = layout.turns[1].flat;
    expect(Math.hypot(endX - x, endY - y)).toBeLessThan(1.001);
    // Nothing is drawn past either end.
    expect(between(-60, -1, at(-1))).toBe("");
    expect(between(length + 1, length + 60, at(length + 1))).toBe("");
  });
  it("finds room for every song of a full side, or the next few on a phone held upright, in order", () => {
    for (let count = 1; count <= 10; count += 1) {
      const waits = Array.from({ length: count }, (_, index) => 30 + index * 200);
      const places = hang(waits, layout, w);
      if (layout.kind === "tall") {
        expect(places.length).toBeLessThanOrEqual(4);
        expect(places.length).toBeGreaterThanOrEqual(Math.min(count, 2));
      } else expect(places).toHaveLength(count);
      places.forEach((place, index) => {
        const before = places[index - 1];
        if (layout.kind === "tall") {
          expect(place.x - place.width / 2).toBeGreaterThan(layout.head.x + 24);
          expect(place.x + place.width / 2).toBeLessThan(layout.right);
          expect(place.y).toBeGreaterThan(layout.top + 2 * layout.bend);
          expect(place.y + 38).toBeLessThan(layout.turns[0].flat[1]);
          if (before) expect(place.y).toBeGreaterThan(before.y + 38);
        } else {
          expect(place.x - place.width / 2).toBeGreaterThan(layout.left);
          expect(place.x + place.width / 2).toBeLessThan(layout.right);
          if (before) expect(place.x).toBeGreaterThan(before.x);
          // Clear of the head on their left, of the row above and of the tape below.
          if (layout.kind === "wide") {
            expect(place.x - place.width / 2).toBeGreaterThan(layout.head.x + 34);
            if (before && place.drop !== before.drop) expect(Math.abs(place.drop - before.drop)).toBeGreaterThan(66 * layout.size);
            expect(place.y + place.drop + 66 * layout.size).toBeLessThan(layout.foot);
          }
          // Neighbours on the same row don't cover each other.
          const same = places.slice(0, index).findLast((each) => each.drop === place.drop);
          if (same && w >= 1000) expect(place.x - same.x).toBeGreaterThanOrEqual(place.width - 1);
        }
      });
    }
  });
});

it("keeps the phone's layout for phones, and grows the controls only on a big monitor", () => {
  expect([layOut(844, 390), layOut(932, 430)].map(({ kind }) => kind)).toEqual(["short", "short"]);
  expect([layOut(1366, 633), layOut(1463, 800)].map(({ kind, size }) => [kind, size])).toEqual([["wide", 1], ["wide", 1]]);
  expect(layOut(2560, 1300).size).toBeCloseTo(1.44, 1);
});

it("leaves the songs out where a page is too low for them", () => {
  expect(hang([30, 200, 400], layOut(320, 440), 320)).toEqual([]);
});

it("hangs nothing after the last song", () => {
  expect(hang([], layOut(1440, 860), 1440)).toEqual([]);
});
