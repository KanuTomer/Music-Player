// There is no player here, only what's inside one. The tape leaves the cassette, runs round the
// page with the songs still to come hanging from it, turns into light at the head and goes back in on
// the other reel. The page is the same for every tape, in the one colour of that tape. What sets them
// apart is that colour and the way each one's wave moves.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Acts, Panel, useAdding } from "./Adding";
import { Deck } from "./Deck";
import { Display } from "./Display";
import { Line } from "./Line";
import { Queue } from "./Queue";
import { NextSymbol, PauseSymbol, PlaySymbol, PreviousSymbol } from "./icons";
import { layOut } from "./layout";
import { addedById, useTapes } from "./data/added";
import type { Tape } from "./data/tapes";
import { player, usePlayer } from "./player/player";
import { useShown } from "./useShown";
import { Wave } from "./wave/Wave";

/** Space and the arrows work wherever the last click was. */
function useKeys() {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const on = event.target as HTMLElement;
      if (on.closest("button, input")) return; // reached with Tab: space presses that button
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
    // In some browsers a phone's keyboard makes the window lower. The page stays as it is, and moves up.
    const typing = () => document.activeElement instanceof HTMLInputElement && window.matchMedia("(pointer: coarse)").matches;
    const update = () =>
      setSize((was) => {
        const now = read();
        return now.w === was.w && now.h < was.h && typing() ? was : now;
      });
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return size;
}

/** How much of the foot of a page `h` high is under a phone's keyboard. */
function useKeyboard(h: number) {
  const [under, setUnder] = useState(0);
  useLayoutEffect(() => {
    const seen = window.visualViewport;
    if (!seen) return;
    const update = () => {
      const hidden = Math.round(h - seen.offsetTop - seen.height);
      setUnder(seen.scale > 1.01 || hidden < 40 ? 0 : hidden); // not when it's only been zoomed in on
    };
    update();
    seen.addEventListener("resize", update);
    seen.addEventListener("scroll", update);
    return () => {
      seen.removeEventListener("resize", update);
      seen.removeEventListener("scroll", update);
    };
  }, [h]);
  return under;
}

export function App() {
  const { tape, song, list, seconds, playing, loading, changing, opening } = usePlayer();
  const { w, h, ratio } = useSize();
  const keyboard = useKeyboard(h);
  const layout = useMemo(() => layOut(w, h, ratio), [w, h, ratio]);
  const { kind, head } = layout;
  const shown = useShown();
  const { id, light, shell } = shown.tape;
  const youtube = useRef<HTMLDivElement>(null);

  useEffect(() => player.start(youtube.current!), []);
  useKeys();
  const adding = useAdding(tape.id);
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
    <div className="page" data-kind={kind} data-playing={playing && !changing} data-typing={keyboard > 120} style={{ height: h, "--keyboard": `${keyboard}px`, "--size": layout.size, "--light": light[0], "--stripe": shell.stripe, "--plastic": shell.plastic } as CSSProperties}>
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

        <section className="desk" data-mode={adding.mode} aria-label="Controls">
          <Display light={light} />
          <div className="keys">
            <Key name="Previous" onPress={player.previous} symbol={PreviousSymbol} />
            <Key name={playing ? "Pause" : "Play"} down={playing} waiting={loading} onPress={player.toggle} symbol={playing ? PauseSymbol : PlaySymbol} />
            <Key name="Next" onPress={player.next} symbol={NextSymbol} />
            <Acts adding={adding} id={id} still={!changing} />
          </div>
          {adding.mode === "tapes" ? <Tabs id={id} /> : <Panel adding={adding} />}
        </section>
      </main>
    </div>
  );
}

/** The six tapes, and those the visitor added in a row of their own. On phones there are two rows, which go on to the side. */
function Tabs({ id }: { id: string }) {
  const tapes = useTapes();
  const row = useRef<HTMLElement>(null);
  const added = tapes.filter((tape) => addedById(tape.id));
  const six = tapes.filter((tape) => !added.includes(tape));
  const half = Math.ceil(six.length / 2);
  const tab = (tape: Tape, at: CSSProperties = {}) => (
    <button key={tape.id} type="button" title={tape.name} style={{ "--stripe": tape.shell.stripe, ...at } as CSSProperties} aria-pressed={tape.id === id} onClick={() => player.insert(tape.id)}>
      <span>{tape.name}</span>
    </button>
  );
  // Where they don't all fit, it's the long names that give way. The one that's in is always in sight.
  useEffect(() => {
    const on = row.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (on) row.current!.scrollLeft = on.offsetLeft - (row.current!.clientWidth - on.offsetWidth) / 2;
  }, [id]);
  return (
    <nav className="tabs" aria-label="Tapes" data-many={tapes.length > 6} ref={row}>
      {six.length > 0 && <div>{six.map((tape, index) => tab(tape, { "--at": `${index < half ? 1 : 2} / ${(index % half) + 1}` } as CSSProperties))}</div>}
      {added.length > 0 && <div className="added">{added.map((tape, index) => tab(tape, { flexShrink: Math.max(0.01, tape.name.length - 8) ** 2, "--at": `${(index % 2) + 1} / ${half + 1 + (index >> 1)}` } as CSSProperties))}</div>}
    </nav>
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
