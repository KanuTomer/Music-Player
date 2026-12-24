import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { Song } from "./data/tapes";
import { hang, type Hung, type Layout } from "./layout";

type Props = { songs: Song[]; /** Seconds until each starts. */ waits: number[]; /** How many there are when the side begins. */ most: number; layout: Layout; w: number; away: boolean };

/** What moves about a card: its place, how far down it hangs, its height, and how much of it there is. */
const PARTS = ["x", "y", "drop", "height", "here"] as const;
type Place = Record<(typeof PARTS)[number], number>;
type Card = { song: Song; goal: Place; now: Place; speed: Place; from: number; leaving: boolean };

const still = (): Place => ({ x: 0, y: 0, drop: 0, height: 0, here: 0 });
const WOUND_IN_MS = 280; // the tape starts to wind back this long after a change begins
const RUN_OUT_MS = 180; // and the new one takes this long to get to the first spindle
const PULL = 10; // how briskly they move
const CARD = 66; // height of a card on a desk, as in styles.css; a slip on a phone held sideways is 38
const SLIP = 38;

/**
 * The songs still to come. They ride on the tape: the next one leaves round the corner towards the
 * head and the rest move up behind it, and when the tape winds in or runs out they go with it. At
 * either end they go under the spindle there, small enough to be hidden by it.
 */
export function Queue({ songs, waits, most, layout, w, away }: Props) {
  const cards = useRef(new Map<string, Card>());
  const elements = useRef(new Map<string, HTMLLIElement>());
  const [, refresh] = useState(0);
  const places = useMemo(() => hang(waits, layout, w, most), [waits, layout, w, most]);
  const width = places[0]?.width ?? 150;
  // Four fifths of the spindle, which is 26 across the middle of a bend of 34.
  const tiny = (((layout.bend * 52) / 34) * 0.8) / width;
  const laidOut = useRef<Layout>(undefined);
  const wasAway = useRef(away);

  // Those that have just left stay on the page until they are out of sight.
  const ids = new Set(songs.map((song) => song.id));
  const shown = [...songs, ...[...cards.current.values()].filter((card) => !ids.has(card.song.id)).map((card) => card.song)];

  useLayoutEffect(() => {
    const { kind, left, right, bend, top } = layout;
    const all = cards.current;
    const now = performance.now();
    const quiet = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    /** In the middle of the spindle at `x`. */
    const into = (x: number, { height }: Place): Place => {
      if (kind === "tall") return { x: x - (width * tiny) / 2, y: top + bend - (height * tiny) / 2, drop: 0, height, here: 0 };
      return { x, y: top + bend - ((kind === "wide" ? CARD : SLIP) * tiny) / 2, drop: 0, height, here: 0 };
    };
    const goalOf = ({ x, y, drop, height = 0 }: Hung): Place => ({ x, y, drop, height, here: 1 });
    const fresh = !songs.some((song) => all.has(song.id) && !all.get(song.id)!.leaving);
    // On the first view, and after the window changes, everything is simply where it belongs.
    const jump = quiet || laidOut.current !== layout;
    const turning = away !== wasAway.current;

    songs.forEach((song, index) => {
      const at = goalOf(places[index]!);
      const goal = away ? into(right - bend, at) : at;
      let card = all.get(song.id);
      if (!card || (fresh && !jump)) {
        // A new side comes out of the cassette. One gone back to returns the way it left.
        const start = jump ? goal : into(fresh ? right - bend : left + bend, at);
        card = { song, goal, now: { ...start }, speed: still(), from: fresh && !jump ? now + RUN_OUT_MS : now, leaving: false };
        all.set(song.id, card);
      } else if (turning) card.from = now + (away ? WOUND_IN_MS : RUN_OUT_MS);
      Object.assign(card, { goal, leaving: false });
      if (jump) Object.assign(card, { now: { ...goal }, speed: still() });
    });
    for (const [id, card] of all) {
      if (ids.has(id)) continue;
      if (wasAway.current && !away) {
        // It went with the old tape.
        all.delete(id);
        elements.current.get(id)?.style.setProperty("opacity", "0");
        continue;
      }
      if (card.leaving) continue;
      Object.assign(card, { leaving: true, from: now, goal: into(left + bend, card.now) });
    }
    laidOut.current = layout;
    wasAway.current = away;
    for (const [id, card] of all) draw(elements.current.get(id), card, tiny);
  });

  useLayoutEffect(() => {
    const all = cards.current;
    let last = performance.now();
    let frame = 0;
    const step = (now: number) => {
      frame = requestAnimationFrame(step);
      const seconds = Math.min(0.5, (now - last) / 1000);
      last = now;
      let gone = false;
      for (const [id, card] of all) {
        if (now < card.from) continue;
        let moved = false;
        for (const part of PARTS) {
          const off = card.goal[part] - card.now[part];
          if (Math.abs(off) < 0.004 && Math.abs(card.speed[part]) < 0.004) continue;
          // A spring that settles without swinging past. In small steps, so slow screens stay calm.
          for (let left = seconds; left > 0; left -= 0.01) {
            const time = Math.min(left, 0.01);
            card.speed[part] += ((card.goal[part] - card.now[part]) * PULL ** 2 - 2 * PULL * card.speed[part]) * time;
            card.now[part] += card.speed[part] * time;
          }
          moved = true;
        }
        if (moved) draw(elements.current.get(id), card, tiny);
        if (card.leaving && card.now.here < 0.02) gone = all.delete(id);
      }
      if (gone) refresh((count) => count + 1);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [tiny]);

  const paper = layout.kind === "wide" ? "paper" : "flag";
  return (
    <ol className="hung" aria-label="Coming up on this side">
      {shown.map((song) => (
        <li
          key={song.id}
          aria-hidden={!ids.has(song.id) || undefined}
          ref={(element) => {
            if (element) elements.current.set(song.id, element);
            else elements.current.delete(song.id);
          }}
          style={{ "--w": `${width}px` } as CSSProperties}
        >
          <div className={paper}>
            <span>{song.title}</span>
            <small>{song.artist.split(", ")[0]}</small>
          </div>
        </li>
      ))}
    </ol>
  );
}

function draw(element: HTMLElement | undefined, { now }: Card, tiny: number) {
  if (!element) return;
  const here = Math.min(1, Math.max(0, now.here));
  element.style.transform = `translate(${now.x.toFixed(2)}px, ${now.y.toFixed(2)}px) scale(${(tiny + (1 - tiny) * here).toFixed(4)})`;
  // Solid until the spindle covers it.
  element.style.opacity = Math.min(1, here / 0.04).toFixed(3);
  element.style.setProperty("--drop", `${now.drop.toFixed(1)}px`);
  element.style.setProperty("--h", `${now.height.toFixed(1)}px`);
}
