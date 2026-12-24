import { useEffect, useMemo, useRef } from "react";
import { onFrame } from "./frames";
import type { Layout } from "./layout";
import { player } from "./player/player";

type Props = { layout: Layout; id: string; light: string; away: boolean };

const APART = 236; // between two marks on the tape

/** Length of the tape's way, which is straight but for quarter turns. */
const lengthOf = ({ path, right, left, top, bend, head }: Layout) => {
  const start = Number(path.split(" ")[2]);
  return start - top - bend + (right - left - 2 * bend) + (head.y - top - 2 * bend) + (head.x - left - bend) + 3 * (Math.PI / 2) * bend;
};

/**
 * The tape on its way round the page, over its spindles and up to the head. What moves on it, the
 * marks and the spindles, are small pieces of their own, so the tape itself is drawn only once.
 */
export function Line({ layout, id, light, away }: Props) {
  const { path, rollers, bend, left, head } = layout;
  const marks = useRef<(HTMLElement | null)[]>([]);
  const turning = useRef<(SVGSVGElement | null)[]>([]);
  const length = useMemo(() => lengthOf(layout), [layout]);
  const count = Math.ceil(length / APART);

  // The tape creeps along while it plays, and the spindles turn with it.
  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let gone = 0;
    let speed = 0;
    let last = performance.now();
    const place = () => {
      marks.current.forEach((each, index) => each && (each.style.offsetDistance = `${((gone + index * APART) % (count * APART)).toFixed(1)}px`));
      for (const each of turning.current) if (each) each.style.transform = `rotate(${(((-gone / bend) * 57.3) % 360).toFixed(2)}deg)`;
    };
    place();
    return onFrame((now) => {
      const { playing, loading, changing } = player.state;
      const passed = Math.min(0.05, (now - last) / 1000);
      last = now;
      speed += ((playing && !loading && !changing && !still.matches ? 70 : 0) - speed) * (1 - Math.exp(-passed * 5));
      if (speed < 0.2) return;
      gone += speed * passed;
      place();
    });
  }, [bend, count]);

  const across = (bend * 52) / 34;
  return (
    <div className={away ? "line line-in" : "line"} aria-hidden="true">
      <svg className="way">
        <defs>
          <linearGradient id="to-light" gradientUnits="userSpaceOnUse" x1={left} y1="0" x2={head.x} y2="0">
            <stop offset="0.35" stopColor="#46342b" />
            <stop offset="1" stopColor={light} />
          </linearGradient>
        </defs>
        <path className="ribbon ribbon-shade-wide" d={path} pathLength="1" />
        <path className="ribbon ribbon-shade" d={path} pathLength="1" />
        <path className="ribbon" d={path} pathLength="1" />
        <path className="ribbon ribbon-lit" d={path} pathLength="1" stroke="url(#to-light)" />
      </svg>
      <div className="marks">
        {Array.from({ length: count }, (_, index) => (
          <i key={index} ref={(each) => void (marks.current[index] = each)} style={{ offsetPath: `path("${path}")` }} />
        ))}
      </div>
      {rollers.map(([x, y], index) => (
        <div key={`${id}${index}`} className="roller" style={{ left: x - across / 2, top: y - across / 2, width: across, height: across }}>
          <svg ref={(each) => void (turning.current[index] = each)} viewBox="-26 -26 52 52">
            {/* Just fits inside the bend of the tape. The small hole shows that it turns. */}
            <circle className="spool" r="26" />
            <circle className="spool-hole" r="7" />
            <circle className="spool-hole" cy="-17" r="2.6" />
          </svg>
        </div>
      ))}
    </div>
  );
}
