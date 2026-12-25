import { useEffect, useRef, useState } from "react";
import { onFrame } from "../frames";
import { TAPE_OUT_MS, WAVE_IN_MS, WAVE_OUT_MS, player } from "../player/player";
import { loadTrack, type BeatTrack } from "./beats";
import { BANDS, Reactive } from "./envelope";
import { LevelTrack } from "./levels";
import { LAMPS, Renderer, type Rgb } from "./renderer";
import { LINES, columnAt, ease, lineAt, look, type Motion, type Stage } from "./shape";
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

type Props = {
  x: number; // the head
  y: number;
  skip: number; // from there to its far side, where the wave starts
  down: boolean; // it runs down the page instead of across
  colour: string; // of the tape, which tints even the dark
};

/** The music as light: a fan of lines that starts at the head and runs off the page. */
export function Wave(props: Props) {
  const where = useRef(props);
  where.current = props;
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
    let points = new Float32Array();
    let shade = new Float32Array(); // how much of the wave has come out, along the page
    let glow = new Float32Array(); // the same for the glow
    const lamps = new Float32Array(LAMPS * 3);
    let light: [Rgb, Rgb] = [WHITE, WHITE];
    let ground: Rgb | undefined; // fades from one tape's to the next
    let lit = 0; // 1: neon while music plays, 0: pale lines, barely tinted, while paused
    let seededFor = "";
    let seed = 0;
    let track: BeatTrack | LevelTrack | null = null;
    let stop = () => {};
    let odd = false;
    let last = 0;
    let out = player.state.opening ? 0 : 1; // how far the wave has come out of the head: 0 not at all, 1 off the page
    let turned = { away: player.state.opening, at: -9999, from: out, wait: 0 }; // when it last had to go in or come out
    let wave = player.state.tape.wave; // the one on the page, which goes in before another comes out

    const measure = () => {
      width = element.clientWidth || window.innerWidth;
      height = element.clientHeight || window.innerHeight;
      // Glowing lines don't need every pixel of a very sharp screen, and pixels are what costs.
      density = Math.min(window.devicePixelRatio || 1, 2, Math.max(1, Math.sqrt(PIXELS / (width * height))));
      renderer.resize(width, height, density);
    };
    const stage = (): Stage => {
      const { x, y, skip, down } = where.current;
      const [long, wide] = down ? [height, width] : [width, height];
      return { x: (down ? y : x) + skip, y: down ? x : y, reach: long * 0.38, width: long, height: wide, scale: Math.min(1.25, Math.max(0.55, wide / 900 || 1)) };
    };

    const progress = (now: number) => {
      const { changing, opening, tape } = player.state;
      if (out <= 0 || tape.wave.form === wave.form) wave = tape.wave;
      const moving = changing || opening;
      const away = moving || wave !== tape.wave;
      // A new tape first has to reach the head. The same one, with another wave, is there already.
      if (away !== turned.away) turned = { away, at: now, from: out, wait: away ? 0 : turned.wait };
      if (moving) turned.wait = TAPE_OUT_MS;
      const passed = now - turned.at;
      if (away) out = turned.from * (1 - ease(passed / WAVE_IN_MS));
      else out = Math.max(turned.from, 1 - (1 - Math.min(1, Math.max(0, passed - turned.wait) / WAVE_OUT_MS)) ** 2);
    };
    /** 1 where the wave has got to, 0 beyond its end. */
    const reached = (along: number, { x, width: long }: Stage) => (out >= 1 ? 1 : ease((x + out * (long + TIP - x) - along) / TIP));

    // Two rows of lamps, above and below the middle of the wave, from the head to the edge of the
    // page. Each shines with the sound that moves the wave there, and more where lines gather. The
    // air holds on to light: it brightens at once, dims slowly and trails behind the lines.
    const shine = (seconds: number, at: Stage) => {
      const { down } = where.current;
      const gap = Math.max(1, (at.height / LINES) * motion.fan);
      const trail = 1 - Math.exp(-seconds * 7);
      for (let lamp = 0; lamp < LAMPS; lamp += 1) {
        const along = at.x + ((at.width - at.x) * (Math.floor(lamp / 2) + 0.5) * 2) / LAMPS;
        const column = columnAt(along, at, wave, motion);
        const y = (line: number) => lineAt(line, column, at, wave.form, motion.fan);
        const line = Math.round((LINES - 1) * (lamp % 2 ? 0.66 : 0.34));
        const apart = Math.abs(y(line + 3) - y(line - 3)) / 6;
        const gathered = Math.min(2.2, Math.max(0.7, gap / Math.max(1, apart)));
        const sound = reactive.pulse[Math.min(BANDS - 1, Math.floor((along / at.width) * BANDS))]!;
        const bright = Math.min(1, 0.55 + (0.3 * at.width) / at.height) * gathered * (0.3 + 2.4 * sound) * column.open * reached(along, at);
        const slot = lamp * 3;
        // Across the page and down it, both in heights of the page.
        lamps[slot + (down ? 1 : 0)] = along / height;
        lamps[slot + (down ? 0 : 1)]! += (y(line) / height - lamps[slot + (down ? 0 : 1)]!) * trail;
        lamps[slot + 2]! += (bright - lamps[slot + 2]!) * (1 - Math.exp(-seconds * (bright > lamps[slot + 2]! ? 16 : player.state.changing ? 6 : 2.6)));
      }
    };

    const draw = (seconds: number) => {
      const flare = ease(reactive.energy * 1.7);
      const at = stage();
      const [along, across] = where.current.down ? [1, 0] : [0, 1]; // which of a point's two numbers is which
      const columns = Array.from({ length: Math.ceil((at.width + PADDING - at.x) / STEP) + 1 }, (_, k) => columnAt(at.x + k * STEP, at, wave, motion));
      if (shade.length !== columns.length) [points, shade, glow] = [new Float32Array(columns.length * 2), new Float32Array(columns.length), new Float32Array(columns.length)];
      columns.forEach(({ open }, k) => {
        shade[k] = reached(at.x + k * STEP, at);
        // Where the lines still lie on top of each other, their light would add up to a flare.
        glow[k] = shade[k]! * (0.03 + 0.97 * open);
        points[k * 2 + along] = (at.x + k * STEP) * density;
      });
      for (let line = 0; line < LINES; line += 1) {
        for (let k = 0; k < columns.length; k += 1) points[k * 2 + across] = lineAt(line, columns[k]!, at, wave.form, motion.fan) * density;
        const [weight, focus] = look(line, wave.form);
        const colour = mix(light[0], light[1], line / (LINES - 1));
        // Blurred anyway, so every second point will do.
        renderer.glow.add(points, glow, 1.2 * density, 5 * density, colour, weight, 2);
        const pale = mix(WHITE, colour, 0.28);
        const soft = density * (1.1 + focus * wave.blur * 2.4);
        renderer.lines.add(points, shade, 0.6 * density, soft, mix(pale, mix(colour, WHITE, 0.6 - 0.3 * focus), lit), (0.7 + 0.25 * lit) * weight * (1 - 0.4 * focus));
      }
      shine(seconds, at);
      const dark = mix([0.0235, 0.0235, 0.0314], rgb(where.current.colour), 0.05);
      ground = ground ? mix(ground, dark, 1 - Math.exp(-seconds * 5)) : dark;
      // On a small screen the lines lie closer together, and so would their light.
      const strength = lit * Math.min(1, 0.35 + (0.65 * at.height) / 800);
      renderer.flush((1.9 + 1.5 * flare) * strength, (0.9 + 1.7 * flare) * strength, mix([0, 0, 0], light[0], 0.16 + 0.4 * lit), ground, lamps);
    };

    const step = (now: number) => {
      // Paused, it only drifts, and half as many pictures show that just as well.
      odd = !odd;
      if (odd && !player.state.playing && lit < 0.02 && out >= 1 && !turned.away) return;
      const seconds = Math.min(0.05, (now - last) / 1000);
      last = now;
      const { tape, song, playing, loading, changing } = player.state;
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

      const fade = 1 - Math.exp(-seconds * 8);
      light = [mix(light[0], rgb(tape.light[0]), fade), mix(light[1], rgb(tape.light[1]), fade)];
      draw(seconds);
    };

    // One quiet frame, redrawn only when the tape or the play state changes.
    const hold = () => {
      const { tape, playing, changing } = player.state;
      out = changing ? 0 : 1;
      turned = { away: changing, at: -9999, from: out, wait: 0 };
      wave = tape.wave;
      motion.fan = changing ? 0 : playing ? 1 : 0.7;
      motion.stir = 1;
      reactive.pulse.fill(playing ? 0.3 : 0);
      reactive.energy = playing ? 0.3 : 0;
      light = [rgb(tape.light[0]), rgb(tape.light[1])];
      lit = playing ? 1 : 0;
      draw(9);
    };
    let held = "";
    const unsubscribe = player.subscribe(() => {
      const { tape, playing, changing } = player.state;
      const key = `${tape.id}${tape.wave.form}${tape.light}${playing}${changing}`;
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
    observer.observe(element);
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
        return <path key={line} opacity={0.7} d={`M0 ${y} C170 ${y - 50} 330 ${y + 50} 500 200 S830 ${y - 50} 1000 ${y}`} />;
      })}
    </svg>
  );
}
