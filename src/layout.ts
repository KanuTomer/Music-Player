// Where everything lies: the way the tape runs round the page, and where the songs hang from it.

type Kind = "wide" | "tall" | "short"; // desks and tablets on their side, phones upright, phones on their side

type Point = [x: number, y: number];
/** Where the tape meets the shell, which it does edge on, and where it lies flat on the page. */
export type Turn = { shell: Point; flat: Point };

export type Layout = {
  kind: Kind;
  h: number; // height of the page
  size: number; // how much larger the controls and cards are on a big monitor
  /** The flat of the tape: up from the cassette, left across the top, down on the left and back. */
  path: string;
  top: number;
  left: number;
  right: number;
  foot: number; // where it runs back under the wave
  bend: number; // radius of its corners
  turns: [leaving: Turn, returning: Turn];
  rollers: Point[];
  comes: Point; // where the songs come from
  goes: Point; // and the spindle they go under on their way to the head
  head: { x: number; y: number }; // on the left, or on a phone held upright at the top, so its light has the length of the page
  cassette: { x: number; y: number; width: number };
};

/** A cassette is this much lower than it is wide. */
export const SHAPE = 638 / 1004;

const LEAN = (-3 * Math.PI) / 180; // how the cassette lies on the page, as in styles.css
/** The rollers in the two corners by the open edge, in the cassette's own units, 1004 across: how far in, how far down, and their radius. */
export const ROLLER = { in: 86, down: 84, r: 25 };
/** The tape goes straight up from the outer side of the right one, and comes in level over the top of the left one. */
export const EXIT = 1004 - ROLLER.in + ROLLER.r;
export const ENTRY = ROLLER.down - ROLLER.r;
/** Depths in the cassette, in 42nds of its width: how far away you are, and the near side of the tape. */
export const EYE = 110;
export const TAPE_NEAR = 1.7;

/**
 * The page round a cassette that lies with its open edge up, all of it in view. The tape makes a
 * full round: out of the shell, across the top, down past the head, and straight back into its side.
 * `ratio` is how many pixels of the screen make one of the page.
 */
export function layOut(w: number, h: number, ratio = 1): Layout {
  const kind: Kind = w < h ? "tall" : h < 560 ? "short" : "wide";
  const size = kind === "wide" ? Math.min(1.6, Math.max(1, Math.min(w / 1440, h / 900))) : 1;
  const lean = Math.sin(-LEAN) / 2; // how far each end is out of level, for a width of 1
  const [top, left, right, bend, width, y] = {
    wide: () => {
      const width = Math.min(w * 0.43, (h * 0.5) / (SHAPE + 2 * lean));
      return [h * 0.12, w * 0.075, w * 0.955, Math.min(34, h * 0.038), width, h - width * (SHAPE + lean) - h * 0.02] as const;
    },
    tall: () => {
      // The controls take the foot of the screen, and the cassette lies just above them.
      const width = Math.min(w * 0.64, h * 0.4);
      return [34, 26, w - Math.max(26, width * 0.09), 16, width, h - TALL_FOOT - width * SHAPE * 0.98] as const;
    },
    short: () => [h * 0.09, w * 0.06, w * 0.955, 18, (h * 0.53) / (SHAPE + lean), h * 0.4] as const,
  }[kind]();

  // The cassette is turned about its middle, and the tape lies deeper than the front of the shell.
  const shrunk = EYE / (EYE + TAPE_NEAR);
  const [halfWide, halfHigh] = [width / 2, (width * SHAPE) / 2];
  const along = ((EXIT / 1004) * width - halfWide) * shrunk;
  const above = halfHigh * shrunk;
  const x = right - halfWide - Math.cos(LEAN) * along - Math.sin(LEAN) * above;
  /** Where a point inside the cassette is on the page. */
  const place = (across: number, down: number): Point => {
    const [dx, dy] = [((across / 1004) * width - halfWide) * shrunk, ((down / 1004) * width - halfHigh) * shrunk];
    return [x + halfWide + Math.cos(LEAN) * dx - Math.sin(LEAN) * dy, y + halfHigh + Math.sin(LEAN) * dx + Math.cos(LEAN) * dy];
  };
  const [out, into] = [place(EXIT, 0), place(4, ENTRY)];
  const foot = Math.round(into[1]);
  const head = {
    // Never so low that it meets the spindle in the corner.
    wide: { x: left, y: Math.min(Math.max(h * 0.42, top + 236), foot - bend * 1.8 - 44) },
    tall: { x: w * 0.36, y: top },
    short: { x: left, y: h * 0.3 },
  }[kind];

  // Flat from a whole pixel of the screen on, so that no seam shows.
  const whole = (place: number) => Math.round(place * ratio) / ratio;
  const long = kind === "wide" ? 120 : 34;
  const turns: Layout["turns"] = [
    { shell: out, flat: [right, whole(out[1] - Math.min(long, (out[1] - top - bend) * 0.5))] },
    { shell: [into[0], foot], flat: [whole(into[0] - Math.min(long, (into[0] - left - bend) * 0.5)), foot] },
  ];
  const corner = `A ${bend} ${bend} 0 0 0`;
  return {
    kind,
    h,
    size,
    top,
    left,
    right,
    foot,
    bend,
    turns,
    head,
    cassette: { x, y, width },
    path: `M ${right} ${turns[0].flat[1]} V ${top + bend} ${corner} ${right - bend} ${top} H ${left + bend} ${corner} ${left} ${top + bend} V ${foot - bend} ${corner} ${left + bend} ${foot} H ${turns[1].flat[0]}`,
    comes: kind === "tall" ? [right, turns[0].flat[1]] : [right - bend, top + bend],
    goes: [kind === "tall" ? right - bend : left + bend, top + bend],
    rollers: [
      [right - bend, top + bend],
      [left + bend, top + bend],
      [left + bend, foot - bend],
    ],
  };
}

/** Height of the controls on a phone held upright. */
export const TALL_FOOT = 242;

export type Hung = { x: number; y: number; drop: number; width: number };

/**
 * Places the songs still to come. `waits` is how long until each starts, in seconds. Across the top
 * they are spaced by time. If the `most` a side ever has waiting don't fit in one row, every other one
 * hangs lower, and stays there as the side plays. On a phone held upright only the next few are on the
 * page, stuck to the side of the tape, the next one first: the rest of it is for the wave.
 */
export function hang(waits: number[], { kind, h, size, top, left, right, bend, turns }: Layout, w: number, most = waits.length): Hung[] {
  const count = waits.length;
  if (!count) return [];
  if (kind === "tall") {
    const from = top + bend * 2 + 6;
    const room = Math.max(0, Math.floor((turns[0].flat[1] - from) / 44));
    return waits.slice(0, Math.min(4, room)).map((_, index) => ({ x: right - 72, y: from + index * 44, drop: 0, width: 136 }));
  }
  const width = kind === "short" ? 122 : size * Math.max(118, Math.min(158, w * 0.104));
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
    const drop = kind === "short" ? (low ? 51 : 8) : low ? Math.max(h * 0.125, 20 + 66 * size) : 14;
    return { x: from + x, y: top + 6, drop, width };
  });
}
