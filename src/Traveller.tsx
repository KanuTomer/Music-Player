import { useLayoutEffect, useRef } from "react";
import { Cassette, type Turned } from "./cassette/Cassette";
import type { Tape } from "./data/tapes";
import { SWAP, type Side } from "./player/player";

export type Trip = {
  tape: Tape;
  side: Side;
  home: boolean; // on its way back to its case, not out of it
  at: number; // how far it is wound, in seconds
  length: number;
  hubs: Turned;
};

/** A cassette on its way between its case and the player. */
export function Traveller({ trip }: { trip: Trip }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = box.current!;
    const well = document.querySelector(".slot")!.getBoundingClientRect();
    const home = document.querySelector(`[data-case="${trip.tape.id}"]`)!.getBoundingClientRect();
    const column = document.querySelector(".cases")!.getBoundingClientRect();
    Object.assign(element.style, { left: `${well.left}px`, top: `${well.top}px`, width: `${well.width}px`, height: `${well.height}px` });
    // In its case it lies wholly under the column of cards.
    const small = Math.min(0.72, (column.width * 0.94) / well.width);
    const y = Math.min(column.bottom - well.height * small * 0.52, Math.max(column.top + well.height * small * 0.52, home.top + home.height / 2));
    const dx = column.left + column.width / 2 - (well.left + well.width / 2);
    const dy = y - (well.top + well.height / 2);
    const at = (part: number, scale: number, turn: number, rise = 0) => `translate(${dx * part}px, ${dy * part - rise}px) rotate(${turn}deg) scale(${scale})`;
    const flat = "0 4px 8px rgb(0 0 0 / .7)";
    const lifted = "26px 38px 46px rgb(0 0 0 / .55)";
    const out: Keyframe[] = [
      { transform: at(1, small, 0), boxShadow: flat, easing: "cubic-bezier(.5,0,.6,.6)" },
      { transform: at(0.46, 0.86, -3.5, 6), boxShadow: "14px 20px 28px rgb(0 0 0 / .6)", offset: 0.36, easing: "cubic-bezier(.3,.4,.4,1)" },
      { transform: at(0, 1.13, 1.2, 12), boxShadow: lifted, offset: 0.74, easing: "cubic-bezier(.6,0,.9,.5)" },
      { transform: at(0, 0.985, 0), boxShadow: flat, offset: 0.93, easing: "ease-out" },
      { transform: at(0, 1, 0), boxShadow: flat },
    ];
    const back: Keyframe[] = [
      { transform: at(0, 1, 0), boxShadow: flat, easing: "cubic-bezier(.2,.7,.4,1)" },
      { transform: at(0, 1.1, -1, 10), boxShadow: lifted, offset: 0.26, easing: "cubic-bezier(.5,0,.5,.7)" },
      { transform: at(0.55, 0.86, 3, 4), boxShadow: "14px 20px 28px rgb(0 0 0 / .6)", offset: 0.66, easing: "cubic-bezier(.3,.4,.5,1)" },
      { transform: at(1, small, 0), boxShadow: flat },
    ];
    const animation = element.animate(trip.home ? back : out, { duration: trip.home ? SWAP.home : SWAP.travel, fill: "both" });
    return () => animation.cancel();
  }, [trip]);
  return (
    <div ref={box} className="traveller">
      <Cassette tape={trip.tape} side={trip.side} duration={trip.length} moving={false} position={() => trip.at} from={trip.hubs} />
    </div>
  );
}
