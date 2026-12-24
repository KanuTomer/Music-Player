import { useEffect, useRef } from "react";
import type { Layout } from "./layout";
import { player } from "./player/player";

type Props = { layout: Layout; id: string; light: string; away: boolean };

/** The tape on its way round the page, over its rollers and up to the head. */
export function Line({ layout: { path, rollers, bend, left, head }, id, light, away }: Props) {
  const shine = useRef<SVGPathElement>(null);
  const turning = useRef<(SVGGElement | null)[]>([]);

  // The tape creeps along while it plays, and the rollers turn with it.
  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let gone = 0;
    let speed = 0;
    let last = performance.now();
    const step = (now: number) => {
      const { playing, loading, changing } = player.state;
      const passed = Math.min(0.05, (now - last) / 1000);
      last = now;
      speed += ((playing && !loading && !changing && !still.matches ? 70 : 0) - speed) * (1 - Math.exp(-passed * 5));
      gone += speed * passed;
      shine.current?.setAttribute("stroke-dashoffset", String(-gone));
      for (const each of turning.current) each?.setAttribute("transform", `rotate(${((-gone / bend) * 57.3) % 360}) scale(${bend / 34})`);
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [bend]);

  return (
    <svg className={away ? "line line-in" : "line"} aria-hidden="true">
      <defs>
        <linearGradient id="to-light" gradientUnits="userSpaceOnUse" x1={left} y1="0" x2={head.x} y2="0">
          <stop offset="0.35" stopColor="#46342b" />
          <stop offset="1" stopColor={light} />
        </linearGradient>
      </defs>
      {rollers.map(([x, y], index) => (
        <g key={index} transform={`translate(${x} ${y})`}>
          <g ref={(each) => void (turning.current[index] = each)}>
            <g key={id} className="roller">
              {/* Just fits inside the bend of the tape. The small hole shows that it turns. */}
              <circle className="spool" r="26" />
              <circle className="spool-hole" r="7" />
              <circle className="spool-hole" cy="-17" r="2.6" />
            </g>
          </g>
        </g>
      ))}
      <path className="ribbon" d={path} pathLength="1" />
      <path className="ribbon ribbon-lit" d={path} pathLength="1" stroke="url(#to-light)" />
      <path ref={shine} className="shine" d={path} strokeDasharray="26 210" />
    </svg>
  );
}
