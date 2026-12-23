import { useEffect, useRef, useState, type RefObject } from "react";
import type { Tape } from "../data/tapes";
import { player } from "../player/player";
import { Aligner, BeatTrack, loadTrack, saveShift } from "./beats";
import { BANDS, Reactive } from "./envelope";
import { LevelTrack } from "./levels";
import type { Live } from "./live";
import { Renderer, type Rgb } from "./renderer";
import { LINES, blur, ease, edgeFade, lineAt, openness, taper, type Deck, type Motion } from "./shape";
import { seedFrom, tempoLevels } from "./tempo";

const STEP = 6;
const PADDING = 40;
const WHITE: Rgb = [0.96, 0.96, 0.98];

const rgb = (hex: string): Rgb => {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
};
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

type Props = { deck: RefObject<HTMLElement | null>; floor: RefObject<HTMLElement | null>; live: RefObject<Live | null> };

export function Wave({ deck, floor: rack, live }: Props) {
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
    let place: Deck = { from: 0, to: 0, mouth: 0, centre: 0, reach: 1, length: 1, scale: 1, span: 1 };
    let floor = 0;
    let behind: [number, number, number, number] = [0, 0, 1, 1];
    let points = new Float32Array();
    let strength = new Float32Array();
    let shade = new Float32Array();
    let light: [Rgb, Rgb] = [WHITE, WHITE];
    let lit = 0; // 1: neon while music plays, 0: plain white lines while paused
    let seededFor = "";
    let seed = 0;
    let track: BeatTrack | LevelTrack | null = null;
    let aligner: Aligner | null = null;
    let frame = 0;
    let last = 0;

    const measure = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      tall = height > width;
      // Up to 2x sharpness, less on very large screens.
      density = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(5_000_000 / (width * height)));
      renderer.resize(width, height, density);
      const box = deck.current!.getBoundingClientRect();
      floor = rack.current!.getBoundingClientRect().top;
      const scale = Math.min(1.25, Math.max(0.55, (tall ? width / 560 : height / 900) || 1));
      place = tall
        ? { from: box.top - height, to: box.bottom - box.height * 0.06, mouth: box.left + box.width / 2, centre: width / 2, reach: Math.max(120, (floor - box.bottom) * 0.9), length: height, scale, span: width }
        : { from: box.left + box.width * 0.05, to: box.right - box.width * 0.05, mouth: box.top + box.height * 0.5, centre: height * 0.47, reach: Math.max(170, box.left * 1.05), length: width, scale, span: height };
      const span = (tall ? height : width) + PADDING * 2;
      const count = Math.ceil(span / STEP) + 1;
      points = new Float32Array(count * 2);
      strength = new Float32Array(count);
      shade = new Float32Array(count);
      behind = [box.left + box.width / 2, box.top + box.height / 2, box.width * 0.95, box.height * 0.8];
    };

    const draw = (tape: Tape) => {
      const { wave } = tape;
      const flare = ease(reactive.energy * 1.7);
      for (let k = 0; k < strength.length; k += 1) {
        const along = k * STEP - PADDING;
        // On phones the lines start at the player and dim behind the tapes.
        const dim = !tall ? 1 : along < place.to ? 0 : 1 - 0.82 * ease((along - floor + 50) / 90);
        // Where the lines bundle together their light adds up, so each one carries less.
        strength[k] = dim * (0.12 + 0.88 * openness(along, place));
      }
      for (let line = 0; line < LINES; line += 1) {
        for (let k = 0; k < strength.length; k += 1) {
          const along = k * STEP - PADDING;
          const across = lineAt(line, along, place, wave, motion);
          shade[k] = strength[k]! * edgeFade(across, place.span);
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
      const behindDeck = (0.05 + 0.1 * flare) * lit;
      renderer.flush(behind, [light[0][0] * behindDeck, light[0][1] * behindDeck, light[0][2] * behindDeck], (1.9 + 1.5 * flare) * lit, (0.9 + 1.7 * flare) * lit);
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
        track = aligner = null;
        void loadTrack(song).then((found) => {
          if (seededFor !== song.id) return;
          track = found;
          aligner = found && new Aligner(found);
        });
      }

      // Listening gives way to the beat when there is nothing to hear, such as at zero volume.
      const heard = sounding && live.current?.read(levels, seconds, player.state.volume / 100);
      if (!sounding) levels.fill(0);
      else if (!heard) {
        const at = player.position();
        // The wave takes a moment to rise, so measured songs are read slightly ahead.
        if (track instanceof LevelTrack) track.read(levels, at + 0.04);
        else tempoLevels(levels, track ? track.at(at) : (at * bpm) / 60, seed, Math.max(0.5, wave.punch), track?.bands);
      } else if (track && aligner && song) {
        const shift = aligner.hear(player.position(), (levels[0]! + levels[1]!) / 2, seconds);
        if (shift !== null) {
          track.shift = shift;
          saveShift(song.video, shift);
        }
      }
      reactive.step(levels, seconds, Math.max(0.6, wave.punch));

      const fan = changing ? 0 : playing ? 1 : 0.7;
      motion.fan += (fan - motion.fan) * (1 - Math.exp(-seconds * (changing ? 9 : 2.6)));
      motion.stir += ((sounding ? 1 : 0) - motion.stir) * (1 - Math.exp(-seconds * 3));
      motion.drift += seconds;
      // Strong passages push the wave along. Without listening, faster songs do too.
      const pace = (0.45 + 2 * reactive.energy) * (heard || track instanceof LevelTrack ? 1 : bpm / 105);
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
    observer.observe(deck.current!);
    observer.observe(rack.current!);
    still.addEventListener("change", run);
    element.addEventListener("webglcontextlost", lost);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      unsubscribe();
      still.removeEventListener("change", run);
      element.removeEventListener("webglcontextlost", lost);
    };
  }, [deck, rack, live]);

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
