import { useEffect, useRef, useState } from "react";
import { onFrame } from "../frames";
import type { Tape } from "../data/tapes";
import { TAPE_OUT_MS, WAVE_IN_MS, WAVE_OUT_MS, player } from "../player/player";
import { loadTrack, type BeatTrack } from "./beats";
import { BANDS, Reactive } from "./envelope";
import { LevelTrack } from "./levels";
import { LAMPS, Renderer, type Rgb } from "./renderer";
import { LINES, blur, ease, edgeFade, lineAt, openness, taper, type Deck, type Motion } from "./shape";
import { seedFrom, tempoLevels } from "./tempo";

const STEP = 6;
const PADDING = 40;
const PIXELS = 2_600_000; // drawn for each picture, at most
const TIP = 220; // length over which the end of a wave on its way out fades
const WHITE: Rgb = [0.96, 0.96, 0.98];

const rgb = (hex: string): Rgb => {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
};
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Where the wave comes from. Read on every frame, so it can follow something that moves. */
export type Source = Partial<{
  from: number; // the opening it leaves, along the screen
  to: number;
  mouth: number; // the height of that opening
  centre: number; // the middle of the fan
  reach: number; // distance over which it fans out
  after: boolean; // only drawn beyond the opening, not before it
  ground: string; // the colour of the dark, before any light
  gather: (along: number) => number; // 0 pulls the lines together at `mouth`, 1 leaves them
}>;
const SOURCE = -4000;

/** The music as light: a fan of lines that starts at `source` and runs off the page. */
export function Wave({ source }: { source: (width: number, height: number) => Source }) {
  const where = useRef(source);
  where.current = source;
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
    let place: Deck = { from: SOURCE, to: SOURCE, mouth: 0, centre: 0, reach: 1, length: 1, scale: 1, span: 1 };
    let points = new Float32Array();
    let shade = new Float32Array();
    let tip = new Float32Array(); // how much of the wave has come out, along the page
    let glow = new Float32Array(); // the same for the glow
    const lamps = new Float32Array(LAMPS * 3);
    let light: [Rgb, Rgb] = [WHITE, WHITE];
    let lit = 0; // 1: neon while music plays, 0: pale lines, barely tinted, while paused
    let seededFor = "";
    let seed = 0;
    let track: BeatTrack | LevelTrack | null = null;
    let stop = () => {};
    let odd = false;
    let last = 0;
    let spot: Source = {};
    let settled = false;
    let out = player.state.opening ? 0 : 1; // how far the wave has come out of the head: 0 not at all, 1 off the page
    let turned = { away: player.state.opening, at: -9999, from: out }; // when it last had to go in or come out

    const measure = () => {
      settled = false;
      width = window.innerWidth;
      height = window.innerHeight;
      // Glowing lines don't need every pixel of a very sharp screen, and pixels are what costs.
      density = Math.min(window.devicePixelRatio || 1, 2, Math.max(1, Math.sqrt(PIXELS / (width * height))));
      renderer.resize(width, height, density);
      const scale = Math.min(1.25, Math.max(0.55, height / 900 || 1));
      const centre = height * 0.47;
      place = { from: SOURCE, to: SOURCE, mouth: centre, centre, reach: 170, length: width, scale, span: height };
      const span = width + PADDING * 2;
      const count = Math.ceil(span / STEP) + 1;
      points = new Float32Array(count * 2);
      shade = new Float32Array(count);
      glow = new Float32Array(count);
      tip = new Float32Array(count);
    };

    const follow = (seconds: number) => {
      spot = where.current(width, height);
      const goal = { ...place, from: SOURCE, to: SOURCE, centre: height * 0.47, mouth: height * 0.47, reach: 170, ...spot };
      const rate = settled ? 1 - Math.exp(-seconds * 12) : 1;
      for (const key of ["from", "to", "mouth", "centre", "reach"] as const) place[key] += (goal[key] - place[key]) * rate;
      settled = true;
    };

    const progress = (now: number) => {
      const away = player.state.changing || player.state.opening;
      if (away !== turned.away) turned = { away, at: now, from: out };
      const passed = now - turned.at;
      if (away) out = turned.from * (1 - ease(passed / WAVE_IN_MS));
      // It waits for the new tape to reach the head.
      else out = Math.max(turned.from, 1 - (1 - Math.min(1, Math.max(0, passed - TAPE_OUT_MS) / WAVE_OUT_MS)) ** 2);
    };
    /** 1 where the wave has got to, 0 beyond its end. */
    const reached = (along: number) => (out >= 1 ? 1 : ease((place.to + out * (width + TIP - place.to) - along) / TIP));

    // Two rows of lamps, above and below the middle of the wave, from the opening to the edge of the
    // page. Each shines with the sound that moves the wave there, and more where lines gather. The
    // air holds on to light: it brightens at once, dims slowly and trails behind the lines.
    const shine = ({ wave }: Tape, seconds: number) => {
      const y = (line: number, along: number) => {
        const across = lineAt(line, along, place, wave, motion);
        return spot.gather ? place.mouth + (across - place.mouth) * spot.gather(along) : across;
      };
      const gap = Math.max(1, wave.gap * place.scale * motion.fan);
      const trail = 1 - Math.exp(-seconds * 7);
      for (let lamp = 0; lamp < LAMPS; lamp += 1) {
        const along = place.to + ((width - place.to) * (Math.floor(lamp / 2) + 0.5) * 2) / LAMPS;
        const line = Math.round((LINES - 1) * (lamp % 2 ? 0.66 : 0.34));
        const apart = Math.abs(y(line + 3, along) - y(line - 3, along)) / 6;
        const gathered = Math.min(2.2, Math.max(0.7, gap / Math.max(1, apart)));
        const sound = reactive.pulse[Math.min(BANDS - 1, Math.floor((along / width) * BANDS))]!;
        const bright = Math.min(1, 0.55 + (0.3 * width) / height) * gathered * (0.3 + 2.4 * sound) * openness(along, place) * reached(along);
        const at = lamp * 3;
        lamps[at] = along / height;
        lamps[at + 1]! += (y(line, along) / height - lamps[at + 1]!) * trail;
        lamps[at + 2]! += (bright - lamps[at + 2]!) * (1 - Math.exp(-seconds * (bright > lamps[at + 2]! ? 16 : player.state.changing ? 6 : 2.6)));
      }
    };

    const draw = (tape: Tape, seconds: number) => {
      const { wave } = tape;
      const flare = ease(reactive.energy * 1.7);
      for (let k = 0; k < tip.length; k += 1) tip[k] = reached(k * STEP - PADDING);
      for (let line = 0; line < LINES; line += 1) {
        for (let k = 0; k < shade.length; k += 1) {
          const along = k * STEP - PADDING;
          let across = lineAt(line, along, place, wave, motion);
          if (spot.gather) across = place.mouth + (across - place.mouth) * spot.gather(along);
          shade[k] = (along > place.from && along < place.to) || (spot.after && along < place.to) ? 0 : edgeFade(across, place.span) * tip[k]!;
          // Where the lines still lie on top of each other, their light would add up to a flare.
          glow[k] = shade[k]! * (0.03 + 0.97 * openness(along, place));
          points[k * 2] = along * density;
          points[k * 2 + 1] = across * density;
        }
        const weight = taper(line);
        const focus = blur(line);
        const colour = mix(light[0], light[1], line / (LINES - 1));
        renderer.glow.add(points, glow, 1.2 * density, 5 * density, colour, weight);
        const pale = mix(WHITE, colour, 0.28);
        const soft = density * (1.1 + focus * wave.blur * 2.4);
        renderer.lines.add(points, shade, 0.6 * density, soft, mix(pale, mix(colour, WHITE, 0.6 - 0.3 * focus), lit), (0.7 + 0.25 * lit) * weight * (1 - 0.4 * focus));
      }
      shine(tape, seconds);
      renderer.flush((1.9 + 1.5 * flare) * lit, (0.9 + 1.7 * flare) * lit, mix([0, 0, 0], light[0], 0.16 + 0.4 * lit), mix([0.0235, 0.0235, 0.0314], rgb(spot.ground ?? "#000000"), 0.05), lamps);
    };

    const step = (now: number) => {
      // Paused, it only drifts, and half as many pictures show that just as well.
      odd = !odd;
      if (odd && !player.state.playing && lit < 0.02 && out >= 1 && !turned.away) return;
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

      progress(now);
      // Closed while it's in, so it opens as it comes out.
      const fan = turned.away || out <= 0 ? 0.1 : playing ? 1 : 0.7;
      motion.fan += (fan - motion.fan) * (1 - Math.exp(-seconds * (changing ? 5 : 2.6)));
      motion.stir += ((sounding ? 1 : 0) - motion.stir) * (1 - Math.exp(-seconds * 3));
      motion.drift += seconds;
      // Strong passages push the wave along. Where only the tempo is known, faster songs do too.
      const pace = (0.45 + 2 * reactive.energy) * (track instanceof LevelTrack ? 1 : bpm / 105);
      motion.travel += seconds * wave.speed * pace * (0.12 + 0.88 * motion.stir);

      // Lights up with the sound and goes out on pause. Between songs it stays as it is.
      if (!playing || sounding) lit += ((playing ? 1 : 0) - lit) * (1 - Math.exp(-seconds * (playing ? 5 : 3.5)));

      light = [rgb(tape.light[0]), rgb(tape.light[1])];
      follow(seconds);
      draw(tape, seconds);
    };

    // One quiet frame, redrawn only when the tape or the play state changes.
    const hold = () => {
      const { tape, playing, changing } = player.state;
      out = changing ? 0 : 1;
      turned = { away: changing, at: -9999, from: out };
      motion.fan = changing ? 0 : playing ? 1 : 0.7;
      motion.stir = 1;
      reactive.pulse.fill(playing ? 0.3 : 0);
      reactive.energy = playing ? 0.3 : 0;
      light = [rgb(tape.light[0]), rgb(tape.light[1])];
      lit = playing ? 1 : 0;
      follow(1);
      draw(tape, 9);
    };
    let held = "";
    const unsubscribe = player.subscribe(() => {
      const { tape, playing, changing } = player.state;
      const key = `${tape.id}${playing}${changing}`;
      if (still.matches && key !== held) hold();
      held = key;
    });

    const run = () => {
      stop();
      last = performance.now();
      if (still.matches) hold();
      else stop = onFrame(step);
    };
    const remeasure = () => {
      measure();
      if (still.matches) hold();
    };
    const lost = (event: Event) => {
      event.preventDefault();
      setFailed(true);
      stop();
    };

    light = [rgb(player.state.tape.light[0]), rgb(player.state.tape.light[1])];
    measure();
    run();
    const observer = new ResizeObserver(remeasure);
    observer.observe(document.documentElement);
    still.addEventListener("change", run);
    element.addEventListener("webglcontextlost", lost);
    return () => {
      stop();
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
