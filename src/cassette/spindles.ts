import { useEffect, useRef } from "react";
import { onFrame } from "../frames";
import type { Turned } from "./Cassette";

/**
 * The player's spindles. They turn with the reels while a tape is on them. With the tape out they
 * come to rest where the next tape's hubs will fit: the hubs have six teeth, so every 60 degrees.
 */
export function useSpindles(free: boolean) {
  const left = useRef<SVGSVGElement>(null);
  const right = useRef<SVGSVGElement>(null);
  const angles = useRef([0, 0]);
  const loose = useRef(false);
  const draw = () => [left, right].forEach((each, index) => each.current && (each.current.style.transform = `rotate(${(angles.current[index]! % 360).toFixed(2)}deg)`));

  useEffect(() => {
    if (!free) return;
    let stop = () => {};
    let rest: number[] = [];
    const settle = () => {
      angles.current = angles.current.map((angle, index) => angle + (rest[index]! - angle) * 0.26);
      draw();
    };
    const timer = window.setTimeout(() => {
      loose.current = true;
      rest = angles.current.map((angle) => Math.round(angle / 60) * 60);
      stop = onFrame(settle);
    }, 450);
    return () => {
      window.clearTimeout(timer);
      stop();
      loose.current = false;
    };
  }, [free]);

  const hubs = useRef<Turned>([0, 0]); // where the hubs of the tape in the player are
  const onTurn = (now: Turned) => {
    hubs.current = now;
    if (loose.current) return;
    // Straight from the hubs, so they can never drift apart; whole teeth keep it from jumping.
    angles.current = now.map((hub, index) => hub + Math.round((angles.current[index]! - hub) / 60) * 60);
    draw();
  };
  return { left, right, hubs, onTurn };
}
