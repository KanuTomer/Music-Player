// The player's display: a two-line fluorescent dot matrix with a spectrum meter, as on an old hi-fi.
import { useEffect, useRef, type CSSProperties } from "react";
import { player, usePlayer } from "./player/player";
import { onFrame } from "./frames";
import { loadTrack, type BeatTrack } from "./wave/beats";
import { BANDS } from "./wave/envelope";
import { LevelTrack } from "./wave/levels";
import { seedFrom, tempoLevels } from "./wave/tempo";

// The usual 5 x 7 capitals, from space to underscore: five columns each, top dot in the lowest bit.
const GLYPHS =
  "0000000000 00005f0000 0007000700 147f147f14 242a7f2a12 2313086462 3649562050 0005030000 001c224100 0041221c00 2a1c7f1c2a 08083e0808 0050300000 0808080808 0060600000 2010080402 " +
  "3e5149453e 00427f4000 7249494946 2141494d33 1814127f10 2745454539 3c4a494931 4121110907 3649494936 464949291e 0036360000 0056360000 0008142241 1414141414 0041221408 0201590906 " +
  "3e415d594e 7c1211127c 7f49494936 3e41414122 7f4141413e 7f49494941 7f09090901 3e41415173 7f0808087f 00417f4100 2040413f01 7f08142241 7f40404040 7f021c027f 7f0408107f 3e4141413e " +
  "7f09090906 3e4151215e 7f09192946 2649494932 03017f0103 3f4040403f 1f2040201f 3f4038403f 6314081463 0304780403 6159494d43 007f414141 0204081020 004141417f 0402010204 4040404040";
const FONT = GLYPHS.split(" ").map((glyph) => glyph.match(/../g)!.map((column) => parseInt(column, 16)));

const ROWS = 16; // two lines of seven, two dots apart
const LINE = 7;
const LOWER = 9; // where the second line starts
const COLUMNS_A_SECOND = 15;
const HOLD = 2.2; // seconds a long line rests before it runs
const GAP = 18; // empty columns between two rounds
const STEPS = ROWS / 2;
const CELL = 6; // columns to a letter
const CELL_MS = 30; // time the sweep takes to rewrite one
const BLEED = 26; // room around the dots for their glow, in pixels of the page
const SHADES = 5; // steps in which a dot goes out

/** A line of text as columns of dots. Accents are dropped, and so is what the display has no shape for. */
export function toColumns(text: string) {
  const plain = text.normalize("NFD").replace(/[‘’´]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").toUpperCase();
  const columns: number[] = [];
  for (const letter of plain.replace(/[^ -_]/g, "").replace(/ {2,}/g, " ").trim()) columns.push(...FONT[letter.charCodeAt(0) - 32]!, 0);
  return columns;
}

/** Whether the display has shapes for most of a text, or it's in another script. */
export function isLatin(text: string) {
  const letters = text.normalize("NFC").match(/\p{L}/gu) ?? [];
  return letters.filter((letter) => /^[a-z]/i.test(letter.normalize("NFD"))).length >= letters.length * 0.6;
}

/** Any script, as high as both lines together, in the letters this computer has for it. */
function drawColumns(text: string) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  let size = 17;
  let box: TextMetrics;
  do {
    context.font = `400 ${(size -= 1)}px system-ui, sans-serif`;
    box = context.measureText(text);
  } while (size > 9 && box.actualBoundingBoxAscent + box.actualBoundingBoxDescent > ROWS);
  canvas.width = Math.max(1, Math.min(4000, Math.ceil(box.width)));
  canvas.height = ROWS;
  context.font = `400 ${size}px system-ui, sans-serif`; // a new size of canvas forgets it
  context.fillStyle = "#fff";
  context.fillText(text, 0, Math.round((ROWS + box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2));
  const { data, width } = context.getImageData(0, 0, canvas.width, ROWS);
  return Array.from({ length: width }, (_, x) => {
    let bits = 0;
    for (let row = 0; row < ROWS; row += 1) if (data[(row * width + x) * 4 + 3]! > 110) bits |= 1 << row;
    return bits;
  });
}

type Line = { columns: number[]; rows: number; since: number; before: number[]; seen: number[] };

function write(line: Line, columns: number[], rows: number, delay: number) {
  Object.assign(line, { columns, rows, since: performance.now() + delay, before: [...line.seen] });
}

/** `light` is the tape's: the deeper colour for the top of the meter, the paler for everything else. */
export function Display({ light }: { light: readonly [string, string] }) {
  const { song, notice, changing, opening } = usePlayer();
  const canvas = useRef<HTMLCanvasElement>(null);
  const colours = useRef(light);
  colours.current = light;
  const title = song?.title ?? "No songs yet";
  const under = notice || (song?.artist ?? "");
  // `before` is what stood there when the text changed, `seen` what stands there now.
  const lines = useRef([0, 1].map((): Line => ({ columns: [], rows: LINE, since: 0, before: [], seen: [] })));

  // Blank while there is no tape in.
  const [upper, lower] = changing || opening ? ["", ""] : [title, under];
  // Another script needs the height of both lines, so there the artist follows the title.
  const both = !notice && !(isLatin(upper) && isLatin(lower)) ? `${upper}   ${lower}` : "";
  const [first, second] = both ? [both, ""] : [upper, lower];
  useEffect(() => write(lines.current[0]!, both ? drawColumns(both) : toColumns(first), both ? ROWS : LINE, 0), [first, both]);
  useEffect(() => write(lines.current[1]!, toColumns(second), both ? 0 : LINE, CELL_MS * 3), [second, both]);

  useEffect(() => {
    const element = canvas.current!;
    const context = element.getContext("2d")!;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const levels = new Float32Array(BANDS);
    const bars = new Float32Array(BANDS);
    const peaks = new Float32Array(BANDS);
    let track: BeatTrack | LevelTrack | null = null;
    let readFor = "";
    let waiting = 0; // seconds spent loading
    let glow = new Float32Array(); // of every dot in the two lines
    let last = performance.now();
    let shown = ""; // what the last picture was made of

    return onFrame((now) => {
      if (now - last < 30) return; // a display like this is never quicker
      const seconds = Math.min(0.1, (now - last) / 1000);
      last = now;
      const { song, tape, playing, loading, changing } = player.state;
      if (song && song.id !== readFor) {
        readFor = song.id;
        track = null;
        void loadTrack(song).then((found) => {
          if (readFor === song.id) track = found;
        });
      }
      if (song && playing && !loading && !changing && !still.matches) {
        const at = player.position();
        if (track instanceof LevelTrack) track.read(levels, at);
        else tempoLevels(levels, track ? track.at(at) : (at * (song.bpm || tape.bpm)) / 60, seedFrom(song.id), Math.max(0.5, tape.wave.punch), track?.bands);
      } else levels.fill(0);
      waiting = loading ? waiting + seconds : 0;

      const ratio = window.devicePixelRatio || 1;
      const bleed = Math.round(BLEED * ratio);
      const [whole, tall] = [Math.round(element.clientWidth * ratio), Math.round(element.clientHeight * ratio)];
      if (element.width !== whole || element.height !== tall) Object.assign(element, { width: whole, height: tall });
      const [width, height] = [whole - 2 * bleed, tall - 2 * bleed]; // of the dots
      // Whole screen pixels to a dot, so that every dot is the same.
      const pitch = Math.max(2, Math.floor(height / ROWS));
      const dot = pitch - Math.max(1, Math.round(pitch * 0.24));
      const top = Math.floor((height - pitch * ROWS) / 2);
      // A small display gets a narrower meter, and the smallest leaves all its room to the words.
      const across = Math.floor(width / pitch);
      const bar = across < 130 ? 4 : 6; // columns to a meter bar, the last one empty
      const bands = across < 90 ? 0 : BANDS;
      const meter = width - (bands * bar - 1) * pitch;
      const room = bands ? Math.floor((meter - pitch * 5) / pitch) : across;

      let made = `${width} ${height} ${colours.current} `;
      const off = new Path2D();
      const upper = new Path2D();
      const lit = [0, 1].map(() => Array.from({ length: SHADES }, () => new Path2D()));
      if (glow.length !== room * ROWS) glow = new Float32Array(room * ROWS);
      const dim = Math.exp(-seconds * 15);
      const hot = new Path2D();
      const faint = new Path2D();
      lines.current.forEach((text, line) => {
        const { columns, rows, since, before, seen } = text;
        const from = line ? LOWER : 0;
        const speed = rows > LINE ? COLUMNS_A_SECOND * 2 : COLUMNS_A_SECOND;
        const round = columns.length + GAP;
        const run = Math.max(0, (now - since) / 1000 - HOLD);
        const cycle = round / speed + HOLD;
        const loops = columns.length - 1 > room;
        // Where motion is unwelcome, the line changes a stretch at a time instead of running.
        const moved = still.matches ? Math.ceil(run / 3) * (room - 12) : Math.min(round, Math.floor((run % cycle) * speed));
        const shift = loops ? moved % round : 0;
        // A solid block runs along the line and leaves the new text behind it, a letter at a time.
        const front = still.matches ? Infinity : Math.floor((now - since) / CELL_MS) * CELL;
        const end = Math.min(room, Math.max(columns.length, before.findLastIndex(Boolean) + 1));
        seen.length = room;
        for (let x = 0; x < room; x += 1) {
          let bits = columns[loops ? (x + shift) % round : x] ?? 0;
          if (x >= front && front < end) bits = x < front + CELL - 1 ? (1 << rows) - 1 : (before[x] ?? 0);
          seen[x] = bits;
          for (let row = 0; row < rows; row += 1) {
            // Dots light at once and take a moment to go out.
            const at = (from + row) * room + x;
            glow[at] = bits & (1 << row) ? 1 : still.matches ? 0 : glow[at]! * dim;
            const shade = Math.max(0, Math.ceil(glow[at]! * SHADES - 0.35));
            made += shade;
            (shade > 0 ? lit[line]![shade - 1]! : off).rect(x * pitch, top + (from + row) * pitch, dot, dot);
          }
        }
      });

      const chase = waiting > 0.3 ? Math.floor(waiting * 9) % BANDS : -1;
      for (let band = 0; band < bands; band += 1) {
        const level = levels[band]!;
        // Up at once, down slowly, with the highest step hanging on for a moment.
        bars[band] = Math.max(level, bars[band]! - seconds * 2.4);
        peaks[band] = Math.max(bars[band]!, peaks[band]! - seconds * 0.55);
        const high = chase === band ? 2 : Math.round(bars[band]! * STEPS);
        const peak = Math.round(peaks[band]! * STEPS);
        made += ` ${high} ${peak}`;
        for (let at = 0; at < STEPS; at += 1) {
          const on = at < high || (at === peak - 1 && peak > 1);
          const warm = at >= STEPS - 2;
          (on ? (warm ? hot : upper) : warm ? faint : off).rect(meter + band * bar * pitch, top + (ROWS - 2 - at * 2) * pitch, (bar - 1) * pitch - (pitch - dot), 2 * pitch - (pitch - dot));
        }
      }

      const paint = (path: Path2D, colour: string, strength: number, glow = 0) => {
        context.globalAlpha = strength;
        context.fillStyle = context.shadowColor = colour;
        context.shadowBlur = glow * pitch;
        context.fill(path);
      };
      if (made === shown) return;
      shown = made;
      const [hotter, usual] = colours.current;
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, whole, tall);
      context.translate(bleed, bleed);
      paint(off, usual, 0.055);
      paint(faint, hotter, 0.08);
      lit.forEach((shades, line) =>
        shades.forEach((path, shade) => {
          const strength = (shade + 1) / SHADES;
          paint(path, usual, (line ? 0.72 : 1) * strength ** 1.5, strength < 1 ? 0 : line ? 1.6 : 2.2);
        }),
      );
      paint(upper, usual, 1, 2.2);
      paint(hot, hotter, 1, 2.2);
    });
  }, []);

  return (
    <div className="screen" title={song ? `${title}, ${under}` : undefined}>
      <canvas ref={canvas} style={{ "--bleed": `${BLEED}px` } as CSSProperties} aria-hidden="true" />
      <p className="spoken" role="status">{`${title}, ${under}`}</p>
    </div>
  );
}
