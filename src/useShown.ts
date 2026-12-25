import { useEffect, useState } from "react";
import type { Tape } from "./data/tapes";
import { SWAP_OUT_MS, usePlayer, type Side } from "./player/player";

export type Shown = { tape: Tape; side: Side; swap: "still" | "out" | "in" };

/** The tape to show: while they change, the old one leaves first and then the new one comes in. */
export function useShown(): Shown {
  const { tape, side, arriving, opening } = usePlayer();
  const [here, setHere] = useState<string>();
  const id = arriving?.id;
  useEffect(() => {
    if (!id) return;
    const timer = window.setTimeout(() => setHere(id), SWAP_OUT_MS);
    return () => {
      window.clearTimeout(timer);
      setHere(undefined);
    };
  }, [id]);
  if (!arriving) return { tape, side, swap: opening ? "in" : "still" };
  return here === id ? { tape: arriving, side: "A", swap: "in" } : { tape, side, swap: "out" };
}
