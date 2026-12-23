import { useEffect, useRef } from "react";
import type { Turned } from "./Cassette";

/**
 * The player's spindles. They turn with the reels while a tape is on them. With the tape out they
 * come to rest where the next tape's hubs will fit: the hubs have six teeth, so every 60 degrees.
 */
export function useSpindles(free: boolean) {
  const left = useRef<SVGGElement>(null);
  const right = useRef<SVGGElement>(null);
  const angles = useRef([0, 0]);
  const loose = useRef(false);
  const draw = () => [left, right].forEach((each, index) => each.current?.setAttribute("transform", `rotate(${angles.current[index]! % 360})`));

  useEffect(() => {
    if (!free) return;
    let frame = 0;
    let rest: number[] = [];
    const settle = () => {
      angles.current = angles.current.map((angle, index) => angle + (rest[index]! - angle) * 0.14);
      draw();
      frame = requestAnimationFrame(settle);
    };
    const timer = window.setTimeout(() => {
      loose.current = true;
      rest = angles.current.map((angle) => Math.round(angle / 60) * 60);
      settle();
    }, 450);
    return () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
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
