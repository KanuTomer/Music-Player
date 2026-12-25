// A clear cassette as a solid thing: 100 x 64 x 12 mm, drawn in tenths of a millimetre, with what is
// inside it at its real depth. Each layer is a plane of its own in 3D, lying still or turning over, so
// there is only one cassette and nothing to change places with.
//
// It lies with its open edge up. The tape comes off the right reel and out of that edge, and when it
// has been round the page it comes in at the side, onto the left reel.
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type Ref } from "react";
import type { Tape } from "../data/tapes";
import { onFrame } from "../frames";
import { ENTRY, EXIT, EYE, ROLLER, TAPE_NEAR } from "../layout";
import { FULL, ReelMotion, tapeRadii } from "./reels";

const [WIDE, HIGH] = [1004, 638];
const HUB_Y = 348;
const LEFT = 288;
const RIGHT = 716;
const BODY = "M 978 638 H 26 Q 0 638 0 612 V 218 L 4 210 V 26 Q 4 0 30 0 H 974 Q 1000 0 1000 26 V 210 L 1004 218 V 612 Q 1004 638 978 638 Z";
const HEAD = "M 190 152 H 814 L 850 0 H 154 Z";
/** What goes right through the shell: for the player's pins and capstans by the open edge, and the two notches in the back. */
const HOLES = [
  ...[262, 742].map((x) => `M ${x - 23} 42 a 23 23 0 1 0 46 0 a 23 23 0 1 0 -46 0 Z`),
  ...[372, 632].map((x) => `M ${x - 21} 30 q 0 -9 9 -9 h 24 q 9 0 9 9 v 24 q 0 9 -9 9 h -24 q -9 0 -9 -9 Z`),
  ...[128, 876].map((x) => `M ${x - 26} 638 v -18 q 0 -5 5 -5 h 42 q 5 0 5 5 v 18 Z`),
].join(" ");
/** Moulded inside it, from one half to the other: the post for the middle screw, and pins that guide the tape. */
const POSTS = [[502, 118, 21], [186, 96, 9], [818, 96, 9]] as const;
const HAND = '"Covered By Your Grace", "Segoe Print", cursive';

// Depths, in 42nds of the cassette's width. The tape is a third as wide as the shell is deep.
const DEEP = 5;
const TAPE = [TAPE_NEAR, 3.3] as const;
const TAPE_PLIES = Array.from({ length: 5 }, (_, index) => TAPE[1] - (index / 4) * (TAPE[1] - TAPE[0]));
const WALL_PLIES = [4.15, 0.85]; // besides those of the tape, which show the wall as well

/** How much smaller something looks at this depth, from straight in front. */
export const shrink = (depth: number) => EYE / (EYE + depth);

export type Turned = [left: number, right: number];

type Props = {
  tape: Tape;
  side: "A" | "B";
  /** The side on its back, while it turns over. */
  back?: "A" | "B";
  /** It is about to go or to turn over, so the rest of the tape runs onto the left reel. */
  ending: boolean;
  duration: number;
  moving: boolean;
  position: () => number;
  onTurn?: (now: Turned) => void;
  /** The tape is out of the shell, on its way round the page. */
  out: boolean;
};

/** Part of a ring between two radii. */
function sector(x: number, inner: number, outer: number, middle: number, width: number) {
  const point = (radius: number, angle: number) => `${x + radius * Math.cos(angle)} ${HUB_Y + radius * Math.sin(angle)}`;
  const [a, b] = [middle - width / 2, middle + width / 2];
  return `M ${point(inner, a)} L ${point(outer, a)} A ${outer} ${outer} 0 0 1 ${point(outer, b)} L ${point(inner, b)} A ${inner} ${inner} 0 0 0 ${point(inner, a)} Z`;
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

/** One of the two halves of the shell, which are the same, so that either can lie on top. */
const Sheet = ({ tape: { shell } }: { tape: Tape }) => (
  <g>
    <path d={BODY} fill={shell.plastic} fillOpacity="0.15" mask="url(#hollow)" />
    {/* The label is film too. */}
    <rect x="78" y="466" width="848" height="132" rx="5" fill={shell.plastic} fillOpacity="0.28" />
    <rect x="78" y="466" width="848" height="132" rx="5" fill="#08080b" fillOpacity="0.22" />
    <path d={BODY} fill="none" stroke={shell.plastic} strokeOpacity="0.48" strokeWidth="9" clipPath="url(#shell)" />
    <path d={BODY} fill="none" stroke="#fff" strokeOpacity="0.36" strokeWidth="2.5" />
    <path d={HOLES} fill="none" stroke="#fff" strokeOpacity="0.4" strokeWidth="2.5" />
  </g>
);

/** The size a name is written in. One in a script with wide letters is written smaller, to fit the label. */
const written = (name: string) => Math.min(62, 660 / [...name].reduce((wide, letter) => wide + (letter > "\u1100" ? 1 : 0.4), 0));

/** What is written and moulded on a side, its screws, and the light on it. Seen from that side only. */
function Ink({ tape, side }: { tape: Tape; side: "A" | "B" }) {
  return (
    <g>
      <path d={HEAD} fill="#fff" fillOpacity="0.03" stroke="#fff" strokeOpacity="0.2" strokeWidth="2.5" />
      <rect x="78" y="466" width="848" height="132" rx="5" fill="none" stroke="#fff" strokeOpacity="0.28" strokeWidth="1.5" />
      <rect x="78" y="466" width="848" height="13" fill={tape.shell.stripe} fillOpacity="0.85" />
      <path d="M 176 536 H 908 M 176 584 H 908" stroke="#fff" strokeOpacity="0.28" strokeWidth="1.6" />
      <text x="122" y="562" className="print" fontSize="74" fontWeight="800" textAnchor="middle" fill="#fff" fillOpacity="0.92">
        {side}
      </text>
      <text x="186" y="531" fontFamily={HAND} fontSize={written(tape.name)} fill="#fff">
        {tape.name}
      </text>
      <text x="186" y="580" fontFamily={HAND} fontSize="38" fill="#fff" fillOpacity="0.9">
        Part {side}
      </text>
      <g className="print" fill="#fff" fillOpacity="0.8">
        <text x="902" y="521" fontSize="27" fontWeight="700" textAnchor="end" fillOpacity="0.6">
          C60
        </text>
      </g>
      <path d={BODY} fill="url(#gloss)" mask="url(#hollow)" />
      <Screw x={33} y={28} turn={20} />
      <Screw x={971} y={28} turn={64} />
      <Screw x={31} y={611} turn={48} />
      <Screw x={973} y={611} turn={5} />
      <Screw x={502} y={118} turn={33} />
    </g>
  );
}

/** The shell at one depth: its outline, its holes and its posts. Many of them make its rounded corners and their sides. */
const Rim = ({ tape: { shell } }: { tape: Tape }) => (
  <g fill="none" stroke={shell.plastic} strokeOpacity="0.13" strokeWidth="4">
    <path d={BODY} />
    <path d={HOLES} strokeOpacity="0.34" />
    {POSTS.map(([x, y, r]) => (
      <circle key={`${x} ${y}`} cx={x} cy={y} r={r} strokeOpacity="0.3" />
    ))}
  </g>
);

/** The felt pad on its leaf spring, in front of the metal plate that keeps noise out, at one depth. */
const Pad = ({ flat }: { flat: boolean }) => (
  <g>
    <path d="M 432 28 V 74 H 572 V 28" stroke="#b9bcc4" strokeOpacity={flat ? 0.55 : 0.3} strokeWidth="4" strokeLinejoin="round" />
    <path d="M 440 66 Q 470 62 482 46 H 522 Q 534 62 564 66" stroke="#d3a35c" strokeOpacity={flat ? 0.85 : 0.5} strokeWidth="4" />
    <rect x="480" y="22" width="44" height="22" rx="3" fill="#b59a78" fillOpacity={flat ? 0.75 : 0.35} />
  </g>
);

const ROLLERS = [ROLLER.in, WIDE - ROLLER.in] as const;

/** From the outer side of the right reel to the outer side of its roller, and straight up and out. */
function leaving(radius: number) {
  const [dx, dy] = [ROLLERS[1] - RIGHT, ROLLER.down - HUB_Y];
  // It touches both on the same side, so it leaves both at the same angle.
  const angle = Math.atan2(dy, dx) + Math.acos((radius - ROLLER.r) / Math.hypot(dx, dy));
  const touch = (x: number, y: number, r: number) => `${(x + r * Math.cos(angle)).toFixed(1)} ${(y + r * Math.sin(angle)).toFixed(1)}`;
  return `M ${touch(RIGHT, HUB_Y, radius)} L ${touch(ROLLERS[1], ROLLER.down, ROLLER.r)} A ${ROLLER.r} ${ROLLER.r} 0 0 0 ${EXIT} ${ROLLER.down} V 0`;
}

/** In over the left roller and down to the outer side of the left reel, so that both reels turn the same way. */
function returning(radius: number) {
  const [dx, dy] = [LEFT - ROLLERS[0], HUB_Y - ROLLER.down];
  // It passes from one side of the roller to the other side of the reel.
  const angle = Math.atan2(dy, dx) - Math.acos((radius + ROLLER.r) / Math.hypot(dx, dy));
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return `M 0 ${ENTRY} H ${ROLLERS[0]} A ${ROLLER.r} ${ROLLER.r} 0 0 1 ${(ROLLERS[0] + ROLLER.r * cos).toFixed(1)} ${(ROLLER.down + ROLLER.r * sin).toFixed(1)} L ${(LEFT - radius * cos).toFixed(1)} ${(HUB_Y - radius * sin).toFixed(1)}`;
}

/**
 * The tape and its reels, at one depth: from its edge you see a line, and many lines behind
 * each other make it as wide as it is. The first and the last also have the flat of the reels.
 */
function Works({ giving, taking, out, flat }: { giving: number; taking: number; out: boolean; flat: boolean }) {
  return (
    <g fill="none">
      <g stroke="#7a4e34" strokeOpacity={flat ? 0.6 : 0.34} strokeWidth="4.5">
        <path className={`strand strand-give${out ? "" : " strand-gone"}`} d={leaving(giving)} />
        <path className={`strand strand-take${out ? "" : " strand-gone"}`} d={returning(taking)} />
      </g>
      {ROLLERS.map((x) => (
        <g key={x} transform={`translate(${x} ${ROLLER.down})`}>
          <circle r={ROLLER.r - 4} fill="#fff" fillOpacity={flat ? 0.2 : 0} stroke="#fff" strokeOpacity={flat ? 0.45 : 0.1} strokeWidth="3" />
          {flat && <circle r="6.5" fill="url(#screw)" />}
        </g>
      ))}
      <Pad flat={flat} />
      {([[LEFT, taking], [RIGHT, giving]] as const).map(([x, r]) => (
        <g key={x}>
          {/* A ring, which ends at the hub, so nothing of it shows through that. */}
          {flat && <circle cx={x} cy={HUB_Y} r={(r + 105) / 2} stroke={`url(#pack-${x})`} strokeWidth={r - 105} />}
          {flat &&
            [-0.75, Math.PI + 0.75].map((angle) => (
              <g key={angle} fill="#ffe9d6">
                <path d={sector(x, 107, r - 2, angle, 0.62)} fillOpacity="0.035" />
                <path d={sector(x, 107, r - 2, angle, 0.3)} fillOpacity="0.05" />
              </g>
            ))}
          {/* The side of the wound tape, and of the hole in its hub. */}
          <circle cx={x} cy={HUB_Y} r={r - 2} stroke="#5a3825" strokeOpacity="0.55" strokeWidth="5" />
          <circle cx={x} cy={HUB_Y} r="55" stroke="#d9d5cb" strokeOpacity="0.4" strokeWidth="5" />
        </g>
      ))}
    </g>
  );
}

const Hub = ({ x, tape, clear }: { x: number; tape: Tape; clear: number }) => (
  <svg className="hub" style={{ left: `${((x - 106) / WIDE) * 100}%`, top: `${((HUB_Y - 106) / HIGH) * 100}%`, width: `${(212 / WIDE) * 100}%` }} viewBox="-106 -106 212 212">
    <path fill={tape.shell.hub} fillOpacity={clear} fillRule="evenodd" d="M -106 0 a 106 106 0 1 0 212 0 a 106 106 0 1 0 -212 0 Z M -52 0 a 52 52 0 1 0 104 0 a 52 52 0 1 0 -104 0 Z" />
    {Array.from({ length: 6 }, (_, index) => (
      <rect key={index} x="-7" y="-54" width="14" height="18" rx="2" fill={tape.shell.hub} fillOpacity={clear} transform={`rotate(${index * 60})`} />
    ))}
  </svg>
);

export function Cassette({ tape, side, back, ending, duration, moving, position, onTurn, out }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const reels = useRef<ReelMotion>(undefined);
  const turned = useRef<Turned>([0, 0]); // every tape goes in with its hubs lined up to the spindles
  const drawn = useRef("");
  const turning = back !== undefined;
  const now = useRef({ duration, moving, onTurn, ending });
  now.current = { duration, moving, onTurn, ending };
  const [progress, setProgress] = useState(() => (duration ? position() / duration : 0));

  // Before the first paint, so the hubs never show at another angle first.
  useLayoutEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let last = performance.now();
    const step = (time: number) => {
      const { duration, moving, ending } = now.current;
      const target = ending ? duration : position();
      if (!reels.current || still.matches) reels.current = new ReelMotion(target, duration);
      const motion = reels.current;
      const { giving, taking } = motion;
      const passed = (time - last) / 1000;
      // The end is wound on quickly, to be done before the loose end of the tape comes round the page.
      for (let round = ending ? 3 : 1; round > 0; round -= 1) motion.step(target, duration, moving, passed);
      last = time;
      // Any faster and the hubs would seem to flicker instead of spin.
      const most = 900 * Math.min(0.05, passed);
      const by = (turned: number) => Math.min(most, Math.max(-most, turned));
      const angles = turned.current;
      angles[0] += by(motion.taking - taking);
      angles[1] += by(motion.giving - giving);
      // Then they come to rest with their teeth where those of the next one will be.
      if (ending && motion.progress > 0.98) angles.forEach((angle, index) => (angles[index] = angle + (Math.round(angle / 60) * 60 - angle) * 0.2));
      const [left, right] = angles.map((angle) => `rotate(${(angle % 360).toFixed(2)}deg)`);
      if (!still.matches && drawn.current !== left! + right!) {
        drawn.current = left! + right!;
        box.current?.querySelectorAll<SVGElement>(".hub").forEach((hub, index) => (hub.style.transform = (index % 2 ? right : left)!));
        now.current.onTurn?.([...angles]);
      }
      // The tape packs change slowly, so they are redrawn only when the difference shows.
      setProgress((before) => (Math.abs(before - motion.progress) > 0.002 ? motion.progress : before));
    };
    step(last);
    return onFrame(step);
  }, [position]);

  const { giving, taking } = tapeRadii(progress);
  const works = TAPE_PLIES.map((depth, index): Ply => [
    depth,
    <>
      <Rim tape={tape} />
      <Works giving={giving} taking={taking} out={out} flat={index === 0 || index === TAPE_PLIES.length - 1} />
    </>,
  ]);
  const lower: Ply[] = [
    ...(turning ? [[DEEP + 0.03, <Ink tape={tape} side={back} />, "ink-back"] satisfies Ply] : []),
    [DEEP, <Sheet tape={tape} />],
    ...[...WALL_PLIES.map((depth): Ply => [depth, <Rim tape={tape} />]), ...works].sort((a, b) => b[0] - a[0]),
  ];
  const upper: Ply[] = [
    [0, <Sheet tape={tape} />],
    [-0.03, <Ink tape={tape} side={side} />, "ink"],
  ];

  return (
    <div ref={box} className="cassette" role="img" aria-label={`${tape.name} cassette, side ${side}`}>
      <Paints />
      <Plies plies={lower} />
      {/* Just outside the tape, which would flicker through them at the same depth. */}
      {[TAPE[1] + 0.05, TAPE[0] - 0.05].map((depth) => (
        <div key={depth} className="hubs" style={{ "--depth": depth } as CSSProperties}>
          <Hub x={LEFT} tape={tape} clear={0.74} />
          <Hub x={RIGHT} tape={tape} clear={0.74} />
        </div>
      ))}
      <Plies plies={upper} />
      {["top", "bottom", "left", "right"].map((each) => (
        <i key={each} className={`edge edge-${each}`} />
      ))}
    </div>
  );
}

type Ply = [depth: number, drawing: ReactNode, className?: string];

const Plies = ({ plies }: { plies: Ply[] }) =>
  plies.map(([depth, drawing, className], index) => (
    <svg key={className ?? index} className={`ply ${className ?? ""}`} style={{ "--depth": depth } as CSSProperties} viewBox={`0 0 ${WIDE} ${HIGH}`}>
      {drawing}
    </svg>
  ));

/** Gradients and masks for all of the above. */
const Paints = () => (
  <svg width="0" height="0" style={{ position: "absolute" }}>
    <defs>
      {[LEFT, RIGHT].map((x) => (
        <radialGradient key={x} id={`pack-${x}`} gradientUnits="userSpaceOnUse" cx={x} cy={HUB_Y} r={FULL}>
          <stop offset="0.4" stopColor="#24160f" stopOpacity="0.8" />
          <stop offset="0.9" stopColor="#3a2519" stopOpacity="0.74" />
          <stop offset="1" stopColor="#4a2f20" stopOpacity="0.6" />
        </radialGradient>
      ))}
      <linearGradient id="screw" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#c9cace" />
        <stop offset="1" stopColor="#55565b" />
      </linearGradient>
      <linearGradient id="gloss" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#fff" stopOpacity="0.3" />
        <stop offset="0.16" stopColor="#fff" stopOpacity="0.08" />
        <stop offset="0.34" stopColor="#fff" stopOpacity="0.02" />
        <stop offset="0.345" stopColor="#fff" stopOpacity="0.13" />
        <stop offset="0.47" stopColor="#fff" stopOpacity="0.05" />
        <stop offset="0.475" stopColor="#fff" stopOpacity="0" />
        <stop offset="1" stopColor="#fff" stopOpacity="0.07" />
      </linearGradient>
      <clipPath id="shell">
        <path d={BODY} />
      </clipPath>
      <mask id="hollow" maskUnits="userSpaceOnUse" x="0" y="0" width={WIDE} height={HIGH}>
        <rect width={WIDE} height={HIGH} fill="#fff" />
        <circle cx={LEFT} cy={HUB_Y} r="56" />
        <circle cx={RIGHT} cy={HUB_Y} r="56" />
        <path d={HOLES} />
      </mask>
    </defs>
  </svg>
);

/** The player's two drive spindles, standing in the well whether or not a tape is on them. */
export function Spindles({ left, right }: { left: Ref<SVGSVGElement>; right: Ref<SVGSVGElement> }) {
  return (
    <div className="spindles" aria-hidden="true">
      <svg viewBox="0 0 1004 638">
        <circle cx={LEFT} cy={HUB_Y} r="50" fill="#0d0e10" />
        <circle cx={RIGHT} cy={HUB_Y} r="50" fill="#0d0e10" />
      </svg>
      {[LEFT, RIGHT].map((x, index) => (
        <svg key={x} ref={index ? right : left} className="arms" style={{ left: `${(x / 1004) * 100}%`, top: `${(HUB_Y / 638) * 100}%` }} viewBox="-50 -50 100 100">
          {[30, 150, 270].map((angle) => (
            <rect key={angle} x="-5.5" y="-45" width="11" height="30" rx="4" fill="#7b7d84" transform={`rotate(${angle})`} />
          ))}
          <circle r="22" fill="#7b7d84" />
        </svg>
      ))}
    </div>
  );
}
