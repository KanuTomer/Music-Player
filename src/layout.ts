// Where everything lies: the way the tape runs round the page, and where the songs hang from it.

export type Kind = "wide" | "tall" | "short"; // desks and tablets on their side, phones upright, phones on their side

export type Layout = {
  kind: Kind;
  h: number; // height of the page
  /** The tape's way: up from the cassette, left across the top, down to the head. */
  path: string;
  top: number;
  left: number;
  right: number;
  bend: number; // radius of its corners
  rollers: [number, number][];
  head: { x: number; y: number };
  cassette: { x: number; y: number; width: number };
};

/** A cassette is this much lower than it is wide. */
export const SHAPE = 638 / 1004;

export function layOut(w: number, h: number): Layout {
  const kind: Kind = w < h ? "tall" : h < 660 ? "short" : "wide";
  let top: number, left: number, right: number, bend: number, head: Layout["head"], cassette: Layout["cassette"];
  if (kind === "tall") {
    // The controls take the foot of the screen, and the cassette lies just above them.
    const width = Math.min(w * 0.62, h * 0.4);
    [top, left, right, bend] = [34, 26, w - 26, 16];
    cassette = { x: w - width + w * 0.05, y: h - TALL_FOOT - width * SHAPE * 0.94, width };
    head = { x: Math.min(w * 0.17, 90), y: cassette.y + width * SHAPE * 0.36 };
  } else if (kind === "short") {
    [top, left, right, bend] = [h * 0.09, w * 0.06, w * 0.95, 18];
    cassette = { x: w * 0.56, y: h * 0.52, width: w * 0.45 };
    head = { x: w * 0.17, y: h * 0.45 };
  } else {
    [top, left, right, bend] = [h * 0.12, w * 0.075, w * 0.93, Math.min(34, h * 0.038)];
    cassette = { x: w * 0.54, y: h * 0.58, width: w * 0.5 };
    // Never so high that the lower row of songs hangs in front of it.
    head = { x: w * 0.2, y: Math.max(h * 0.47, top + 292) };
  }
  const start = cassette.y + cassette.width * SHAPE * 0.3;
  const corner = `A ${bend} ${bend} 0 0 0`;
  return {
    kind,
    h,
    top,
    left,
    right,
    bend,
    head,
    cassette,
    path: `M ${right} ${start} V ${top + bend} ${corner} ${right - bend} ${top} H ${left + bend} ${corner} ${left} ${top + bend} V ${head.y - bend} ${corner} ${left + bend} ${head.y} H ${head.x}`,
    rollers: [
      [right - bend, top + bend],
      [left + bend, top + bend],
      [left + bend, head.y - bend],
    ],
  };
}

/** Height of the controls on a phone held upright. */
export const TALL_FOOT = 242;

export type Hung = { x: number; y: number; drop: number; width: number; height?: number; low: boolean };

/**
 * Places the songs still to come. `waits` is how long until each starts, in seconds. Across the top
 * they are spaced by time. If the `most` a side ever has waiting don't fit in one row, every other one
 * hangs lower, and stays there as the side plays. On a phone held upright they are stuck to the side
 * of the tape instead, the next one first.
 */
export function hang(waits: number[], { kind, h, top, left, right, bend, cassette }: Layout, w: number, most = waits.length): Hung[] {
  const count = waits.length;
  if (!count) return [];
  if (kind === "tall") {
    const from = top + bend + 14;
    const step = Math.min(58, (cassette.y - 16 - from) / count);
    const width = Math.min(right - left - 40, 460);
    return waits.map((_, index) => ({ x: right - 6 - width, y: from + index * step, drop: 0, width, height: step - 4, low: false }));
  }
  const width = kind === "short" ? 122 : Math.max(118, Math.min(158, w * 0.104));
  const from = left + bend + width / 2 + 34;
  const room = right - bend - width / 2 - 34 - from;
  const crowded = most * (width + 12) > room + width;
  const least = Math.min(crowded ? width / 2 + 9 : width + 12, count > 1 ? room / (count - 1) : room);
  const whole = Math.max(1500, waits.at(-1)!);
  let free = 0;
  return waits.map((wait, index) => {
    // Never so far along that those still to come don't fit behind it.
    const x = Math.min(room - (count - 1 - index) * least, Math.max(free, (wait / whole) * room));
    free = x + least;
    // Counted from the last, so a song keeps its row when the one in front has gone.
    const low = crowded && (count - 1 - index) % 2 === 1;
    const drop = kind === "short" ? (low ? 51 : 8) : low ? h * 0.125 : 14;
    return { x: from + x, y: top + 6, drop, width, low };
  });
}
