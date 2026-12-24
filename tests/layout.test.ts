import { describe, expect, it } from "vitest";
import { SHAPE, hang, layOut, TALL_FOOT } from "../src/layout";

const SCREENS = [
  [2560, 1440],
  [1920, 1000],
  [1440, 860],
  [1280, 680],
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
  it("keeps the tape's route on the page and the head clear of its corner", () => {
    expect(layout.path).not.toMatch(/NaN|undefined/);
    const { top, left, right, head, bend, cassette } = layout;
    expect(top).toBeGreaterThan(20);
    expect(left).toBeGreaterThan(0);
    expect(right).toBeLessThan(w);
    expect(head.x).toBeGreaterThan(left + bend);
    expect(head.y - bend).toBeGreaterThan(top + bend);
    expect(cassette.y).toBeLessThan(h);
    if (layout.kind === "tall") expect(cassette.y + cassette.width * SHAPE * 0.8).toBeLessThan(h - TALL_FOOT + 30);
  });
  it("finds room for every song of a full side, in order", () => {
    for (let count = 1; count <= 10; count += 1) {
      const waits = Array.from({ length: count }, (_, index) => 30 + index * 200);
      const places = hang(waits, layout, w);
      expect(places).toHaveLength(count);
      places.forEach((place, index) => {
        const before = places[index - 1];
        if (layout.kind === "tall") {
          expect(place.height!).toBeGreaterThan(14);
          expect(place.y + place.height!).toBeLessThan(layout.cassette.y);
          if (before) expect(place.y).toBeGreaterThanOrEqual(before.y + before.height!);
        } else {
          expect(place.x - place.width / 2).toBeGreaterThan(layout.left);
          expect(place.x + place.width / 2).toBeLessThan(layout.right);
          if (before) expect(place.x).toBeGreaterThan(before.x);
          // Neighbours on the same row don't cover each other.
          const same = places.slice(0, index).findLast((each) => each.low === place.low);
          if (same && w >= 1000) expect(place.x - same.x).toBeGreaterThanOrEqual(place.width - 1);
        }
      });
    }
  });
});

it("hangs nothing after the last song", () => {
  expect(hang([], layOut(1440, 860), 1440)).toEqual([]);
});
