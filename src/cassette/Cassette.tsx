// A compact cassette at its real proportions: 100.4 x 63.8 mm, drawn in tenths of a millimetre.
// Hubs, screws and holes were measured from a photo of a TDK D46.
import { useEffect, useRef, useState, type CSSProperties, type Ref } from "react";
import type { Tape } from "../data/tapes";
import { ReelMotion, fitText, tapeRadii } from "./reels";

const HUB_Y = 290;
const LEFT = 288;
const RIGHT = 716;
const BODY = "M 26 0 H 978 Q 1004 0 1004 26 V 420 L 1000 428 V 612 Q 1000 638 974 638 H 30 Q 4 638 4 612 V 428 L 0 420 V 26 Q 0 0 26 0 Z";
const HEAD = "M 190 486 H 814 L 850 638 H 154 Z";
const HAND = '"Covered By Your Grace", "Segoe Print", cursive';

/** Part of a ring between two radii, for the slots in a hub. */
function slot(x: number, inner: number, outer: number, middle: number, width: number) {
  const point = (radius: number, angle: number) => `${x + radius * Math.cos(angle)} ${HUB_Y + radius * Math.sin(angle)}`;
  const [a, b] = [middle - width / 2, middle + width / 2];
  return `M ${point(inner, a)} L ${point(outer, a)} A ${outer} ${outer} 0 0 1 ${point(outer, b)} L ${point(inner, b)} A ${inner} ${inner} 0 0 0 ${point(inner, a)} Z`;
}

function Pack({ x, radius }: { x: number; radius: number }) {
  // Light catches wound tape in two opposite wedges that stay put while the reel turns.
  const shine = (angle: number, spread: number) => slot(x, 104, radius - 2, angle, spread);
  return (
    <g>
      <circle cx={x} cy={HUB_Y} r={radius} fill="url(#pack)" />
      {Array.from({ length: Math.floor((radius - 112) / 9) }, (_, index) => (
        <circle key={index} cx={x} cy={HUB_Y} r={radius - 5 - index * 9} fill="none" stroke="#000" strokeOpacity={index % 3 ? 0.13 : 0.26} strokeWidth="1.6" />
      ))}
      {[-0.75, 2.39].map((angle) => (
        <g key={angle} fill="#ffe9d6">
          <path d={shine(angle, 0.62)} fillOpacity="0.045" />
          <path d={shine(angle, 0.3)} fillOpacity="0.07" />
        </g>
      ))}
      <circle cx={x} cy={HUB_Y} r={radius} fill="none" stroke="#6b4a37" strokeOpacity="0.6" strokeWidth="1.5" />
    </g>
  );
}

function Hub({ x, tape, ref }: { x: number; tape: Tape; ref: Ref<SVGGElement> }) {
  return (
    <g>
      {/* The player's drive spindle, seen through the hub. It turns with the reel. */}
      <circle cx={x} cy={HUB_Y} r="56" fill="#060607" />
      <g ref={ref}>
        <circle cx={x} cy={HUB_Y} r="22" fill="#26272a" stroke="#4a4b50" strokeWidth="2" />
        {[0, 120, 240].map((angle) => (
          <rect key={angle} x={x - 5} y={HUB_Y - 34} width="10" height="18" rx="3" fill="#3a3b40" transform={`rotate(${angle + 30} ${x} ${HUB_Y})`} />
        ))}
        <path
          fill={tape.shell.hub}
          fillRule="evenodd"
          d={`M ${x - 106} ${HUB_Y} a 106 106 0 1 0 212 0 a 106 106 0 1 0 -212 0 Z M ${x - 52} ${HUB_Y} a 52 52 0 1 0 104 0 a 52 52 0 1 0 -104 0 Z`}
        />
        {Array.from({ length: 14 }, (_, index) => (
          <path key={index} d={slot(x, 77, 97, (index / 14) * Math.PI * 2, 0.32)} fill="#1b1310" fillOpacity="0.72" />
        ))}
        {/* The clip that holds the end of the tape. */}
        <path d={slot(x, 74, 106, -1.9, 0.72)} fill={tape.shell.stripe} />
        <circle cx={x} cy={HUB_Y} r="68" fill="none" stroke="#000" strokeOpacity="0.2" strokeWidth="2" />
        <circle cx={x} cy={HUB_Y} r="53" fill="none" stroke="#000" strokeOpacity="0.28" strokeWidth="3" />
        {Array.from({ length: 6 }, (_, index) => (
          <rect key={index} x={x - 7} y={HUB_Y - 54} width="14" height="18" rx="2" fill={tape.shell.hub} transform={`rotate(${index * 60} ${x} ${HUB_Y})`} />
        ))}
      </g>
    </g>
  );
}

function Screw({ x, y, turn }: { x: number; y: number; turn: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${turn})`}>
      <circle r="17" fill="#000" fillOpacity="0.35" />
      <circle r="13" fill="url(#screw)" />
      <path d="M -7 0 H 7 M 0 -7 V 7" stroke="#0c0c0d" strokeWidth="3.6" strokeLinecap="round" />
    </g>
  );
}

type Props = {
  tape: Tape;
  side: "A" | "B";
  title: string;
  artist: string;
  /** Length of this side of the tape, in seconds. */
  duration: number;
  moving: boolean;
  /** How far along the side the tape is, in seconds, read on every frame. */
  position: () => number;
};

export function Cassette({ tape, side, title, artist, duration, moving, position }: Props) {
  const leftHub = useRef<SVGGElement>(null);
  const rightHub = useRef<SVGGElement>(null);
  const reels = useRef<ReelMotion>(undefined);
  const now = useRef({ duration, moving });
  now.current = { duration, moving };
  const [progress, setProgress] = useState(() => (duration ? position() / duration : 0));

  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let last = performance.now();
    const step = (time: number) => {
      const { duration, moving } = now.current;
      const target = position();
      if (!reels.current || still.matches) reels.current = new ReelMotion(target, duration);
      const motion = reels.current;
      motion.step(target, duration, moving, (time - last) / 1000);
      last = time;
      if (!still.matches) {
        leftHub.current?.setAttribute("transform", `rotate(${motion.left % 360} ${LEFT} ${HUB_Y})`);
        rightHub.current?.setAttribute("transform", `rotate(${motion.right % 360} ${RIGHT} ${HUB_Y})`);
      }
      // The tape packs change slowly, so they are redrawn only when the difference shows.
      setProgress((before) => (Math.abs(before - motion.progress) > 0.002 ? motion.progress : before));
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [position]);

  const { plastic, print, stripe } = tape.shell;
  const { left, right } = tapeRadii(progress);
  const heading = fitText(title || "No songs yet", 690, 62, 36, 0.42);
  const performer = fitText(artist, 690, 38, 28, 0.42);
  const packs = (
    <>
      <Pack x={LEFT} radius={left} />
      <Pack x={RIGHT} radius={right} />
    </>
  );
  const hubs = (
    <>
      <Hub ref={leftHub} x={LEFT} tape={tape} />
      <Hub ref={rightHub} x={RIGHT} tape={tape} />
    </>
  );

  return (
    <svg className="cassette" viewBox="0 0 1004 638" role="img" aria-label={`${tape.name} cassette, side ${side}`} style={{ "--print": print } as CSSProperties}>
      <defs>
        <radialGradient id="pack">
          <stop offset="0.4" stopColor="#2a1b14" />
          <stop offset="0.93" stopColor="#38251b" />
          <stop offset="1" stopColor="#1d120d" />
        </radialGradient>
        <linearGradient id="screw" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#c9cace" />
          <stop offset="1" stopColor="#55565b" />
        </linearGradient>
        <linearGradient id="gloss" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.2" />
          <stop offset="0.05" stopColor="#fff" stopOpacity="0.05" />
          <stop offset="0.75" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.28" />
        </linearGradient>
        <pattern id="grip" width="8" height="8" patternUnits="userSpaceOnUse">
          <path d="M 0 0 H 8" stroke="#000" strokeOpacity="0.3" strokeWidth="2.6" />
        </pattern>
        <clipPath id="window">
          <rect x="112" y="196" width="780" height="188" rx="10" />
        </clipPath>
      </defs>

      <path d={BODY} fill={plastic} />
      <rect x="106" y="190" width="792" height="200" rx="14" fill="#000" fillOpacity="0.45" />
      <rect x="112" y="196" width="780" height="188" rx="10" fill="#131316" />
      <g clipPath="url(#window)">
        {packs}
        {hubs}
        <path d="M 112 196 H 470 L 402 384 H 112 Z" fill="#fff" fillOpacity="0.05" />
      </g>

      {/* The paper label, written on by hand. */}
      <g>
        <rect x="78" y="44" width="848" height="132" rx="5" fill="#f3f0e6" />
        <rect x="78" y="44" width="848" height="13" fill={stripe} />
        <path d="M 176 114 H 908 M 176 162 H 908" stroke="#7f8fa3" strokeOpacity="0.55" strokeWidth="1.6" />
        <text x="122" y="140" className="print" fontSize="74" fontWeight="800" textAnchor="middle" fill="#1b1b1e">
          {side}
        </text>
        <text x="186" y="109" fontFamily={HAND} fontSize={heading.size} fill="#1c2c66">
          {heading.shown}
        </text>
        <text x="186" y="158" fontFamily={HAND} fontSize={performer.size} fill="#1c2c66">
          {performer.shown}
        </text>
      </g>

      {/* The maker's print: the same on every tape in the range. */}
      <g className="print" fill={print}>
        <text x="82" y="441" fontSize="37" fontWeight="750">
          {tape.name}
        </text>
        <text x="922" y="427" fontSize="17" fontWeight="600" textAnchor="end">
          Normal bias 120 µs EQ
        </text>
        <text x="922" y="450" fontSize="17" fontWeight="600" textAnchor="end">
          IEC I / Type I
        </text>
      </g>

      {/* The thicker part where the player's head reaches in. */}
      <path d={HEAD} fill={plastic} />
      <path d={HEAD} fill="url(#grip)" fillOpacity="0.7" />
      <path d={HEAD} fill="none" stroke="#000" strokeOpacity="0.35" strokeWidth="3" />
      <path d="M 190 487 H 814" stroke="#fff" strokeOpacity="0.35" strokeWidth="2.5" />
      {[262, 742].map((x) => (
        <circle key={x} cx={x} cy="603" r="22" fill="#050506" stroke="#fff" strokeOpacity="0.16" strokeWidth="2" />
      ))}
      {[343, 621].map((x) => (
        <rect key={x} x={x} y="568" width="40" height="38" rx="9" fill="#050506" stroke="#fff" strokeOpacity="0.16" strokeWidth="2" />
      ))}

      <path d={BODY} fill="url(#gloss)" />
      <path d={BODY} fill="none" stroke="#fff" strokeOpacity="0.22" strokeWidth="3" />
      <Screw x={31} y={27} turn={20} />
      <Screw x={973} y={27} turn={64} />
      <Screw x={33} y={610} turn={48} />
      <Screw x={971} y={610} turn={5} />
      <Screw x={502} y={533} turn={33} />
    </svg>
  );
}
