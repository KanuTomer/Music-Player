// There is no player here, only what's inside one. The tape leaves the cassette, runs round the
// page with the songs still to come hanging from it, turns into light at the head and goes back in on
// the other reel. The page is the same for every tape, in the one colour of that tape. What sets them
// apart is that colour and the way each one's wave moves.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Deck } from "./Deck";
import { Display } from "./Display";
import { Line } from "./Line";
import { Queue } from "./Queue";
import { NextSymbol, PauseSymbol, PlaySymbol, PreviousSymbol } from "./icons";
import { layOut } from "./layout";
import { TAPES } from "./data/tapes";
import { player, usePlayer } from "./player/player";
import { useShown } from "./useShown";
import { Wave } from "./wave/Wave";

/** Space and the arrows work wherever the last click was. */
function useKeys() {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const on = event.target as HTMLElement;
      if (on.closest("button")) return; // reached with Tab: space presses that button
      if (event.key === " ") {
        if (!event.repeat) player.toggle();
      } else if (event.key === "ArrowRight") player.seek(player.state.seconds + 5);
      else if (event.key === "ArrowLeft") player.seek(player.state.seconds - 5);
      else return;
      event.preventDefault();
    };
    // A button clicked with the mouse doesn't hold on to the keys. (A key press has detail 0.)
    const onClick = (event: MouseEvent) => {
      if (event.detail > 0) (event.target as HTMLElement).closest("button")?.blur();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("click", onClick);
    };
  }, []);
}

function useSize() {
  const read = () => (typeof window === "undefined" ? { w: 1440, h: 860, ratio: 1 } : { w: window.innerWidth, h: window.innerHeight, ratio: window.devicePixelRatio });
  const [size, setSize] = useState(read);
  useLayoutEffect(() => {
    const update = () => setSize(read());
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return size;
}

export function App() {
  const { song, list, seconds, playing, loading, changing, opening } = usePlayer();
  const { w, h, ratio } = useSize();
  const layout = useMemo(() => layOut(w, h, ratio), [w, h, ratio]);
  const { kind, head } = layout;
  const shown = useShown();
  const { id, light, shell } = shown.tape;
  const youtube = useRef<HTMLDivElement>(null);

  useEffect(() => player.start(youtube.current!), []);
  useKeys();
  useEffect(() => {
    document.title = song && playing ? `${song.title} by ${song.artist}` : "Sidetape";
  }, [song, playing]);

  const tick = Math.floor(seconds);
  const [coming, waits] = useMemo(() => {
    const coming = list.slice(list.findIndex((each) => each.id === song?.id) + 1);
    let wait = (song?.seconds ?? 0) - tick;
    const waits = coming.map((each) => {
      const now = wait;
      wait += each.seconds;
      return now;
    });
    return [coming, waits];
  }, [list, song, tick]);

  return (
    <div className="page" data-kind={kind} data-playing={playing && !changing} style={{ "--size": layout.size, "--light": light[0], "--stripe": shell.stripe, "--plastic": shell.plastic } as CSSProperties}>
      <div ref={youtube} className="youtube" aria-hidden="true" inert />
      <Wave x={head.x} y={head.y} skip={kind === "wide" ? 34 : 20} down={kind === "tall"} colour={light[0]} />
      <main>
        <h1 className="spoken">Sidetape</h1>
        <Line layout={layout} away={changing || opening} />
        <div className="head" style={{ left: head.x, top: head.y }} aria-hidden="true">
          <i />
        </div>
        <Queue songs={coming} waits={waits} most={list.length - 1} layout={layout} w={w} away={changing || opening} />
        <Deck shown={shown} at={layout.cassette} out={!changing && !opening} />

        <section className="desk" aria-label="Controls">
          <Display light={light} />
          <div className="keys">
            <Key name="Previous" onPress={player.previous} symbol={PreviousSymbol} />
            <Key name={playing ? "Pause" : "Play"} down={playing} waiting={loading} onPress={player.toggle} symbol={playing ? PauseSymbol : PlaySymbol} />
            <Key name="Next" onPress={player.next} symbol={NextSymbol} />
          </div>
          <nav className="tabs" aria-label="Tapes">
            {TAPES.map((each) => (
              <button key={each.id} type="button" style={{ "--stripe": each.shell.stripe } as CSSProperties} aria-pressed={each.id === id} onClick={() => player.insert(each.id)}>
                {each.name}
              </button>
            ))}
          </nav>
        </section>
      </main>
    </div>
  );
}

type KeyProps = { name: string; symbol: ReactNode; onPress: () => void; down?: boolean; waiting?: boolean };

function Key({ name, symbol, onPress, down, waiting }: KeyProps) {
  return (
    <button type="button" className="key" data-down={down} aria-busy={waiting} aria-label={name} title={name} onClick={onPress}>
      {symbol}
    </button>
  );
}
