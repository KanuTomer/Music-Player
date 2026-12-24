import { useEffect, useMemo, useRef } from "react";
import { onFrame } from "./frames";
import type { Layout, Turn } from "./layout";
import { player } from "./player/player";
import { wayOf } from "./way";

type Props = { layout: Layout; away: boolean };

const APART = 236; // between two glints on the tape
const LONG = 96; // a glint
const RUN_MS = 700; // the whole tape goes round the page in this time, when it comes and when it goes

/**
 * The tape on its way round the page, over its spindles and past the head: a brown film, thin
 * enough for the wave to shine through. What moves on it, the glints and the spindles, are small
 * pieces of their own, so the tape itself is drawn only once.
 */
export function Line({ layout, away }: Props) {
  const { kind, path, rollers, bend, turns } = layout;
  const glints = useRef<(SVGSVGElement | null)[]>([]);
  const turning = useRef<(SVGSVGElement | null)[]>([]);
  const way = useMemo(() => wayOf(layout), [layout]);
  const count = Math.ceil((way.length + LONG) / APART);

  // When the tape last began to run out to the cassette, or out of it.
  const ran = useRef({ away, at: -Infinity });
  if (ran.current.away !== away) ran.current = { away, at: performance.now() };

  // The tape creeps along while it plays, and the spindles turn with it.
  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let gone = 0;
    let speed = 0;
    let last = performance.now();
    const lines: string[] = [];
    const place = () => {
      glints.current.forEach((each, index) => {
        if (!each) return;
        // Drawn from its middle, where its gradient is brightest.
        const middle = ((gone + index * APART) % (count * APART)) - LONG / 2;
        const origin = way.at(middle);
        const line = way.between(middle - LONG / 2, middle + LONG / 2, origin);
        // It fades towards the ends of the flat tape, where that turns on its edge.
        each.style.opacity = (0.13 * Math.min(1, Math.max(0, Math.min(middle, way.length - middle) / LONG - 0.5))).toFixed(3);
        each.style.transform = `translate(${origin[0].toFixed(2)}px, ${origin[1].toFixed(2)}px)`;
        // It changes shape only in the bends. Everywhere else it just moves along.
        if (line === lines[index]) return;
        lines[index] = line;
        each.firstElementChild!.setAttribute("d", line);
      });
      turning.current.forEach((each) => each && (each.style.transform = `rotate(${(((-gone / bend) * 57.3) % 360).toFixed(2)}deg)`));
    };
    place();
    return onFrame((now) => {
      const { playing, loading, changing } = player.state;
      const passed = Math.min(0.05, (now - last) / 1000);
      last = now;
      const running = now - ran.current.at < RUN_MS;
      const wanted = still.matches ? 0 : running ? 1300 : playing && !loading && !changing ? 70 : 0;
      speed += (wanted - speed) * (1 - Math.exp(-passed * (running ? 14 : 9)));
      if (speed < 0.2) return;
      gone += speed * passed;
      place();
    });
  }, [bend, count, way]);

  const across = (bend * 52) / 34;
  return (
    <>
      <div className={away ? "line line-in" : "line"} aria-hidden="true">
        <svg className="way">
          <defs>
            <radialGradient id="glint" gradientUnits="userSpaceOnUse" cx="0" cy="0" r={LONG / 2}>
              <stop offset="0" stopColor="#ffd2a4" />
              <stop offset="0.35" stopColor="#ffd2a4" stopOpacity="0.72" />
              <stop offset="0.7" stopColor="#ffd2a4" stopOpacity="0.2" />
              <stop offset="1" stopColor="#ffd2a4" stopOpacity="0" />
            </radialGradient>
          </defs>
          {/* Strokes on strokes for a soft shadow. A blurred one costs more to draw than everything else. */}
          {[13, 9, 5, 1].map((wider) => (
            <path key={wider} className="ribbon ribbon-shade" d={path} pathLength="1" style={{ strokeWidth: `calc(var(--ribbon) + ${wider}px)` }} />
          ))}
          <path className="ribbon" d={path} pathLength="1" />
        </svg>
        <div className="glints">
          {Array.from({ length: count }, (_, index) => (
            <svg key={index} ref={(each) => void (glints.current[index] = each)}>
              <path stroke="url(#glint)" />
            </svg>
          ))}
        </div>
        {rollers.map(([x, y], index) => (
          <div key={index} className="roller" style={{ left: x - across / 2, top: y - across / 2, width: across, height: across }}>
            <svg ref={(each) => void (turning.current[index] = each)} viewBox="-26 -26 52 52">
              {/* Just fits inside the bend of the tape. The small hole shows that it turns. */}
              <circle className="spool" r="26" />
              <circle className="spool-hole" r="7" />
              <circle className="spool-hole" cy="-17" r="2.6" />
            </svg>
          </div>
        ))}
      </div>
      {turns.map((turn, index) => (
        <Twist key={index} {...turn} wide={kind === "wide" ? 15 : 9} name={index ? "in" : "out"} there={!away} />
      ))}
    </>
  );
}

/**
 * The tape right outside the shell. Inside it is seen from its edge and on the page from its face, so
 * here it makes a quarter turn.
 */
function Twist({ shell, flat, wide, name, there }: Turn & { wide: number; name: string; there: boolean }) {
  const [dx, dy] = [flat[0] - shell[0], flat[1] - shell[1]];
  const long = Math.hypot(dx, dy);
  const outline = (more: number) => {
    const side = (sign: number) =>
      Array.from({ length: 21 }, (_, index) => {
        const t = index / 20;
        const half = Math.max(1.6, ((wide + more) / 2) * Math.sin((t * Math.PI) / 2) ** 1.3) * sign;
        return `${(shell[0] + dx * t - (dy / long) * half).toFixed(2)} ${(shell[1] + dy * t + (dx / long) * half).toFixed(2)}`;
      });
    return `M ${side(-1).join(" L ")} L ${side(1).reverse().join(" L ")} Z`;
  };
  return (
    <svg className={`twist twist-${name}`} data-there={there} aria-hidden="true">
      <linearGradient id={`turning-${name}`} gradientUnits="userSpaceOnUse" x1={shell[0]} y1={shell[1]} x2={flat[0]} y2={flat[1]}>
        <stop offset="0" stopColor="#7a4e34" stopOpacity="0.95" />
        <stop offset="0.35" stopColor="#8d5f41" stopOpacity="0.85" />
        <stop offset="0.75" stopColor="#523020" stopOpacity="0.68" />
        <stop offset="1" stopColor="#422618" stopOpacity="0.6" />
      </linearGradient>
      {/* The same soft shadow as the rest has. */}
      {[13, 9, 5, 1].map((wider) => (
        <path key={wider} d={outline(wider)} fill="#000" fillOpacity="0.07" transform="translate(0 5)" />
      ))}
      <path d={outline(0)} fill={`url(#turning-${name})`} />
    </svg>
  );
}
