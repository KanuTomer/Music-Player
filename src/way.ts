import type { Layout } from "./layout";

type Point = [x: number, y: number];

/**
 * The tape's way measured along its length: `at` is the place so many pixels along it, and `between`
 * a line that follows it, drawn from `origin`. There is nothing before its start or past its end.
 */
export function wayOf({ left, right, top, bend, foot, turns }: Layout) {
  const straight = (x: number, y: number, dx: number, dy: number, length: number) => ({ length, bent: false, at: (s: number): Point => [x + dx * s, y + dy * s] });
  /** A quarter turn, anticlockwise, from `turn` quarters on. */
  const corner = (x: number, y: number, turn: number) => ({
    length: (Math.PI / 2) * bend,
    bent: true,
    at: (s: number): Point => [x + bend * Math.cos(turn * (Math.PI / 2) + s / bend), y - bend * Math.sin(turn * (Math.PI / 2) + s / bend)],
  });
  const start = turns[0].flat[1];
  let from = 0;
  const pieces = [
    straight(right, start, 0, -1, start - top - bend),
    corner(right - bend, top + bend, 0),
    straight(right - bend, top, -1, 0, right - left - 2 * bend),
    corner(left + bend, top + bend, 1),
    straight(left, top + bend, 0, 1, foot - top - 2 * bend),
    corner(left + bend, foot - bend, 2),
    straight(left + bend, foot, 1, 0, turns[1].flat[0] - left - bend),
  ].map((piece) => {
    const placed = { ...piece, from, to: from + piece.length };
    from = placed.to;
    return placed;
  });
  const length = from;
  const at = (s: number) => {
    const piece = pieces.find((each) => s < each.to) ?? pieces.at(-1)!;
    return piece.at(s - piece.from);
  };
  const between = (a: number, b: number, [x, y]: Point) => {
    const [begin, end] = [Math.max(0, a), Math.min(b, length)];
    if (begin >= end) return "";
    const show = (point: Point) => `${(point[0] - x + 0).toFixed(1)} ${(point[1] - y + 0).toFixed(1)}`.replaceAll("-0.0", "0.0");
    let line = `M ${show(at(begin))}`;
    for (const piece of pieces) {
      if (piece.to <= begin || piece.from >= end) continue;
      line += ` ${piece.bent ? `A ${bend} ${bend} 0 0 0` : "L"} ${show(piece.at(Math.min(end, piece.to) - piece.from))}`;
    }
    return line;
  };
  return { length, at, between };
}
