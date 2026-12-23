import { useEffect, useRef, useState } from "react";
import type { Tape } from "../data/tapes";
import { player } from "../player/player";
import { loadTrack, type BeatTrack } from "./beats";
import { BANDS, Reactive } from "./envelope";
import { LevelTrack } from "./levels";
import { Renderer, type Rgb } from "./renderer";
import { LINES, blur, ease, edgeFade, lineAt, taper, type Deck, type Motion } from "./shape";
import { seedFrom, tempoLevels } from "./tempo";

const STEP = 6;
const PADDING = 40;
const WHITE: Rgb = [0.96, 0.96, 0.98];

const rgb = (hex: string): Rgb => {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
};
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** The lines spread from a point this far off the screen, so they lie fanned out all the way across. */
const SOURCE = -4000;

/** The whole background: lines from side to side, or from top to bottom on a phone held upright. */
export function Wave() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const element = canvas.current!;
    let renderer: Renderer;
    try {
      renderer = new Renderer(element);
    } catch {
      setFailed(true);
      return;
    }
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const reactive = new Reactive();
    const levels = new Float32Array(BANDS);
    const motion: Motion = { drift: 8, travel: 3, fan: 0, stir: 0, pulse: reactive.pulse };
    let width = 0;
    let height = 0;
    let density = 1;
    let tall = false;
    let place: Deck = { from: SOURCE, to: SOURCE, mouth: 0, centre: 0, reach: 1, length: 1, scale: 1, span: 1 };
    let points = new Float32Array();
    let shade = new Float32Array();
    let light: [Rgb, Rgb] = [WHITE, WHITE];
    let lit = 0; // 1: neon while music plays, 0: plain white lines while paused
    let seededFor = "";
    let seed = 0;
    let track: BeatTrack | LevelTrack | null = null;
    let frame = 0;
    let last = 0;

    const measure = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      tall = height > width;
      // Up to 2x sharpness, less on very large screens.
      density = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(5_000_000 / (width * height)));
      renderer.resize(width, height, density);
      const scale = Math.min(1.25, Math.max(0.55, (tall ? width / 560 : height / 900) || 1));
      const centre = tall ? width / 2 : height * 0.47;
      place = { from: SOURCE, to: SOURCE, mouth: centre, centre, reach: 170, length: tall ? height : width, scale, span: tall ? width : height };
      const span = (tall ? height : width) + PADDING * 2;
      const count = Math.ceil(span / STEP) + 1;
      points = new Float32Array(count * 2);
      shade = new Float32Array(count);
    };

    const draw = (tape: Tape) => {
      const { wave } = tape;
      const flare = ease(reactive.energy * 1.7);
      for (let line = 0; line < LINES; line += 1) {
        for (let k = 0; k < shade.length; k += 1) {
          const along = k * STEP - PADDING;
          const across = lineAt(line, along, place, wave, motion);
          shade[k] = edgeFade(across, place.span);
          points[k * 2] = (tall ? across : along) * density;
          points[k * 2 + 1] = (tall ? along : across) * density;
        }
        const weight = taper(line);
        const focus = blur(line);
        const colour = mix(light[0], light[1], line / (LINES - 1));
        renderer.glow.add(points, shade, 1.2 * density, 5 * density, colour, weight);
        const soft = density * (1.1 + focus * wave.blur * 2.4);
        renderer.lines.add(points, shade, 0.6 * density, soft, mix(WHITE, mix(colour, WHITE, 0.72 - 0.3 * focus), lit), (0.7 + 0.25 * lit) * weight * (1 - 0.4 * focus));
      }
      renderer.flush((1.9 + 1.5 * flare) * lit, (0.9 + 1.7 * flare) * lit);
    };

    const step = (now: number) => {
      const seconds = Math.min(0.05, (now - last) / 1000);
      last = now;
      const { tape, song, playing, loading, changing } = player.state;
      const { wave } = tape;
      const sounding = playing && !loading && !changing;
      const bpm = song?.bpm || tape.bpm;

      if (song && song.id !== seededFor) {
        seededFor = song.id;
        seed = seedFrom(song.id);
        track = null;
        void loadTrack(song).then((found) => {
          if (seededFor !== song.id) return;
          track = found;
        });
      }

      if (sounding) {
        const at = player.position();
        // The wave takes a moment to rise, so measured songs are read slightly ahead.
        if (track instanceof LevelTrack) track.read(levels, at + 0.04);
        else tempoLevels(levels, track ? track.at(at) : (at * bpm) / 60, seed, Math.max(0.5, wave.punch), track?.bands);
      } else levels.fill(0);
      reactive.step(levels, seconds, Math.max(0.6, wave.punch));

      const fan = changing ? 0 : playing ? 1 : 0.7;
      motion.fan += (fan - motion.fan) * (1 - Math.exp(-seconds * (changing ? 9 : 2.6)));
      motion.stir += ((sounding ? 1 : 0) - motion.stir) * (1 - Math.exp(-seconds * 3));
      motion.drift += seconds;
      // Strong passages push the wave along. Where only the tempo is known, faster songs do too.
      const pace = (0.45 + 2 * reactive.energy) * (track instanceof LevelTrack ? 1 : bpm / 105);
      motion.travel += seconds * wave.speed * pace * (0.12 + 0.88 * motion.stir);

      // Lights up with the sound and goes out on pause. Between songs it stays as it is.
      if (!playing || sounding) lit += ((playing ? 1 : 0) - lit) * (1 - Math.exp(-seconds * (playing ? 5 : 3.5)));

      const rate = 1 - Math.exp(-seconds * 4);
      light = [mix(light[0], rgb(tape.light[0]), rate), mix(light[1], rgb(tape.light[1]), rate)];
      draw(tape);
      frame = requestAnimationFrame(step);
    };

    // One quiet frame, redrawn only when the tape or the play state changes.
    const hold = () => {
      const { tape, playing, changing } = player.state;
      motion.fan = changing ? 0 : playing ? 1 : 0.7;
      motion.stir = 1;
      reactive.pulse.fill(playing ? 0.3 : 0);
      reactive.energy = playing ? 0.3 : 0;
      light = [rgb(tape.light[0]), rgb(tape.light[1])];
      lit = playing ? 1 : 0;
      draw(tape);
    };
    let held = "";
    const unsubscribe = player.subscribe(() => {
      const { tape, playing, changing } = player.state;
      const key = `${tape.id}${playing}${changing}`;
      if (still.matches && key !== held) hold();
      held = key;
    });

    const run = () => {
      cancelAnimationFrame(frame);
      last = performance.now();
      if (still.matches) hold();
      else frame = requestAnimationFrame(step);
    };
    const remeasure = () => {
      measure();
      if (still.matches) hold();
    };
    const lost = (event: Event) => {
      event.preventDefault();
      setFailed(true);
      cancelAnimationFrame(frame);
    };

    light = [rgb(player.state.tape.light[0]), rgb(player.state.tape.light[1])];
    measure();
    run();
    const observer = new ResizeObserver(remeasure);
    observer.observe(document.documentElement);
    still.addEventListener("change", run);
    element.addEventListener("webglcontextlost", lost);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      unsubscribe();
      still.removeEventListener("change", run);
      element.removeEventListener("webglcontextlost", lost);
    };
  }, []);

  return (
    <>
      <canvas ref={canvas} className="wave" aria-hidden="true" hidden={failed} />
      {failed && <StillWave />}
    </>
  );
}

function StillWave() {
  return (
    <svg className="wave wave-still" viewBox="0 0 1000 400" preserveAspectRatio="none" aria-hidden="true">
      {Array.from({ length: LINES }, (_, line) => {
        const y = 200 + (line - 7) * 14;
        return <path key={line} opacity={taper(line)} d={`M0 ${y} C170 ${y - 50} 330 ${y + 50} 500 200 S830 ${y - 50} 1000 ${y}`} />;
      })}
    </svg>
  );
}
