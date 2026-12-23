// The player's display: a two-line fluorescent dot matrix with a spectrum meter, as on an old hi-fi.
import { useEffect, useRef } from "react";
import { player, usePlayer } from "./player/player";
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
const LOWER = 9; // where the second line starts
const LIT = "#86f7e2";
const HOT = "#ff8a5c";
const COLUMNS_A_SECOND = 15;
const HOLD = 2.2; // seconds a long line rests before it runs
const GAP = 18; // empty columns between two rounds
const STEPS = ROWS / 2;

/** A line of text as columns of dots. Accents are dropped, and so is what the display has no shape for. */
export function toColumns(text: string) {
  const plain = text.normalize("NFD").replace(/[‘’´]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").toUpperCase();
  const columns: number[] = [];
  for (const letter of plain.replace(/[^ -_]/g, "").replace(/ {2,}/g, " ").trim()) columns.push(...FONT[letter.charCodeAt(0) - 32]!, 0);
  return columns;
}

export function Display() {
  const { song, notice } = usePlayer();
  const canvas = useRef<HTMLCanvasElement>(null);
  const title = song?.title ?? "No songs yet";
  const under = notice || (song?.artist ?? "");
  const lines = useRef([{ columns: [] as number[], since: 0 }, { columns: [] as number[], since: 0 }]);

  useEffect(() => void (lines.current[0] = { columns: toColumns(title), since: performance.now() }), [title]);
  useEffect(() => void (lines.current[1] = { columns: toColumns(under), since: performance.now() }), [under]);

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
    let frame = 0;
    let last = performance.now();

    const step = (now: number) => {
      frame = requestAnimationFrame(step);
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
      const width = Math.round(element.clientWidth * ratio);
      const height = Math.round(element.clientHeight * ratio);
      if (element.width !== width || element.height !== height) Object.assign(element, { width, height });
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

      const off = new Path2D();
      const upper = new Path2D();
      const lower = new Path2D();
      const hot = new Path2D();
      const faint = new Path2D();
      lines.current.forEach(({ columns, since }, line) => {
        const y = top + (line ? LOWER : 0) * pitch;
        const round = columns.length + GAP;
        const run = Math.max(0, (now - since) / 1000 - HOLD);
        const cycle = round / COLUMNS_A_SECOND + HOLD;
        const loops = columns.length - 1 > room;
        // Where motion is unwelcome, the line changes a stretch at a time instead of running.
        const moved = still.matches ? Math.ceil(run / 3) * (room - 12) : Math.min(round, Math.floor((run % cycle) * COLUMNS_A_SECOND));
        const shift = loops ? moved % round : 0;
        for (let x = 0; x < room; x += 1) {
          const bits = columns[loops ? (x + shift) % round : x] ?? 0;
          for (let row = 0; row < 7; row += 1) (bits & (1 << row) ? (line ? lower : upper) : off).rect(x * pitch, y + row * pitch, dot, dot);
        }
      });

      const chase = waiting > 0.3 ? Math.floor(waiting * 9) % BANDS : -1;
      for (let band = 0; band < bands; band += 1) {
        const level = levels[band]!;
        // Up at once, down slowly, with the highest step hanging on for a moment.
        bars[band] = Math.max(level, bars[band]! - seconds * 2.4);
        peaks[band] = Math.max(bars[band]!, peaks[band]! - seconds * 0.55);
        const lit = chase === band ? 2 : Math.round(bars[band]! * STEPS);
        const peak = Math.round(peaks[band]! * STEPS);
        for (let at = 0; at < STEPS; at += 1) {
          const on = at < lit || (at === peak - 1 && peak > 1);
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
      context.clearRect(0, 0, width, height);
      paint(off, LIT, 0.055);
      paint(faint, HOT, 0.08);
      paint(lower, LIT, 0.72, 1.6);
      paint(upper, LIT, 1, 2.2);
      paint(hot, HOT, 1, 2.2);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div className="screen" title={song ? `${title}, ${under}` : undefined}>
      <canvas ref={canvas} aria-hidden="true" />
      <p className="spoken" role="status">{`${title}, ${under}`}</p>
    </div>
  );
}
