// One desk, seen from above. The tapes lie on the left and go into the player; the wave runs
// across the desk beneath them.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Display } from "./Display";
import { Traveller, type Trip } from "./Traveller";
import { Cassette, Spindles } from "./cassette/Cassette";
import { useSpindles } from "./cassette/spindles";
import type { Tape } from "./data/tapes";
import { NextSymbol, PauseSymbol, PlaySymbol, PreviousSymbol } from "./icons";
import { SIDE_SECONDS, SWAP, TAPES, player, usePlayer, type PlayerState } from "./player/player";
import { Wave } from "./wave/Wave";

/** How often the tape tumbles through the air instead of simply turning over. */
const TUMBLE_CHANCE = 0.1;

const atStart = () => 0;
/** The song that crosses the half hour still fits on the side. */
const sideLength = ({ used, song }: PlayerState) => Math.max(SIDE_SECONDS, used + (song?.seconds ?? 0));

/** Space and the arrows work wherever the last click was. */
function useKeys() {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const on = event.target as HTMLElement;
      if (on.closest("button")) return; // reached with Tab: space presses that button
      if (event.key === " ") {
        if (!event.repeat) player.toggle();
      } else if (on.closest("input")) return; // the arrows move the volume
      else if (event.key === "ArrowRight") player.seek(player.state.seconds + 5);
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

type Swap = { to: Tape; trips: Trip[]; opened: boolean };

/** The cassettes on their way while tapes change, and when the new tape's card opens. */
function useSwap(arriving: Tape | null, leave: () => Trip) {
  const [swap, setSwap] = useState<Swap | null>(null);
  useEffect(() => {
    if (!arriving || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let old: Trip;
    const fresh: Trip = { tape: arriving, side: "A", home: false, at: 0, length: SIDE_SECONDS, hubs: [0, 0] };
    const show = (trips: Trip[], opened: boolean) => setSwap({ to: arriving, trips, opened });
    const timers = [
      window.setTimeout(() => show([(old = leave())], false), SWAP.open),
      window.setTimeout(() => show([old], true), SWAP.open + SWAP.home * 0.55),
      window.setTimeout(() => show([old, fresh], true), SWAP.open + SWAP.leave),
      window.setTimeout(() => show([fresh], true), SWAP.open + SWAP.home),
    ];
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [arriving]);
  return swap && swap.to === arriving ? swap : null;
}

export function App() {
  const state = usePlayer();
  const { tape, song, list, arriving, coming, playing, loading, changing, volume } = state;
  const youtube = useRef<HTMLDivElement>(null);
  const [raised, setRaised] = useState(false); // on phones: the cards are pulled up
  const swap = useSwap(arriving, () => {
    const { tape, side } = player.state;
    // It leaves just as it lay in the player, wound as far as it was played.
    return { tape, side, home: true, at: player.tapePosition(), length: sideLength(player.state), hubs: spindles.hubs.current };
  });
  const trips = swap?.trips ?? [];
  const spindles = useSpindles(trips.length > 0 || coming !== null);
  const open = swap?.opened ? swap.to : tape; // whose card shows its songs
  // Decided once, as each turn begins.
  const tumbles = useMemo(() => coming !== null && Math.random() < TUMBLE_CHANCE, [coming]);

  useEffect(() => player.start(youtube.current!), []);
  useKeys();
  useEffect(() => {
    document.title = song && playing ? `${song.title} by ${song.artist}` : "Sidetape";
  }, [song, playing]);

  const choose = (each: Tape) => {
    setRaised(each.id === tape.id && !raised);
    player.insert(each.id);
  };

  return (
    <div className="scene" style={{ "--light": tape.light[0], "--stripe": tape.shell.stripe } as CSSProperties}>
      <div ref={youtube} className="youtube" aria-hidden="true" inert />
      <Wave />
      <div className="lamp-light" />

      <main className="layout">
        <nav className={raised ? "cases cases-raised" : "cases"} aria-label="Tapes">
          {TAPES.map((each) => {
            const chosen = each.id === open.id;
            const inside = each.id === tape.id && !changing;
            return (
              <article key={each.id} data-case={each.id} className={chosen ? "case case-open" : "case"} style={{ "--stripe": each.shell.stripe } as CSSProperties}>
                <button type="button" className="strip" aria-pressed={each.id === tape.id} onClick={() => choose(each)}>
                  <span>{each.name}</span>
                  <small>{chosen && inside ? `side ${state.side}` : `${each.songs.length} songs`}</small>
                </button>
                <div className="card" inert={!chosen}>
                  {inside && (
                    <ol key={state.side} style={{ "--lines": list.length } as CSSProperties}>
                      {list.map((line) => (
                        <li key={line.id} aria-current={line.id === song?.id || undefined}>
                          <span>{line.title}</span>
                          <small>{line.artist.split(", ")[0]}</small>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              </article>
            );
          })}
        </nav>
        {raised && <button type="button" className="behind-cases" aria-label="Lower the cards" onClick={() => setRaised(false)} />}

        <section className="machine" aria-label="Cassette player">
          <h1>Sidetape</h1>
          <div className="door">
            <div className={coming ? `well well-open${tumbles ? " well-tumble" : ""}` : "well"}>
              <Spindles left={spindles.left} right={spindles.right} />
              <div className="slot" style={{ opacity: trips.length ? 0 : undefined }}>
                <div className="lift">
                  <div className="turn" style={{ "--plastic": tape.shell.plastic } as CSSProperties}>
                    <div className="face">
                      <Cassette
                        key={`${tape.id}${state.side}`}
                        tape={tape}
                        side={state.side}
                        duration={sideLength(state)}
                        moving={playing && !loading && !changing}
                        position={player.tapePosition}
                        onTurn={spindles.onTurn}
                      />
                    </div>
                    {coming && (
                      <>
                        {Array.from({ length: 23 }, (_, layer) => (
                          <i key={layer} className="slab" style={{ "--layer": layer } as CSSProperties} />
                        ))}
                        <i className="edge edge-top" />
                        <i className="edge edge-bottom" />
                        <i className="edge edge-left" />
                        <i className="edge edge-right" />
                        <div className="face face-back">
                          <Cassette tape={tape} side={coming.side} duration={SIDE_SECONDS} moving={false} position={atStart} />
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
            <div className={changing ? "lid lid-up" : "lid"} aria-hidden="true">
              <i className="lid-inside" />
              <i className="lid-window" />
              <i className="lid-side lid-left" />
              <i className="lid-side lid-right" />
              <i className="lid-lip" />
              <i className="lid-front" />
            </div>
            <i className="hinge" />
            <i className="hinge" />
          </div>
          <Display />
          <div className="keys">
            <Key name="Previous" onPress={player.previous} symbol={PreviousSymbol} />
            <Key name={playing ? "Pause" : "Play"} down={playing} waiting={loading} onPress={player.toggle} symbol={playing ? PauseSymbol : PlaySymbol} />
            <Key name="Next" onPress={player.next} symbol={NextSymbol} />
          </div>
          <label className="volume">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5Z" fill="currentColor" />
            </svg>
            <input type="range" min={0} max={100} value={volume} aria-label="Volume" style={{ "--at": `${volume}%` } as CSSProperties} onChange={(event) => player.setVolume(Number(event.target.value))} />
          </label>
        </section>
      </main>

      {trips.map((trip) => (
        <Traveller key={`${trip.tape.id}${trip.home}`} trip={trip} />
      ))}
    </div>
  );
}

type KeyProps = { name: string; symbol: ReactNode; onPress: () => void; down?: boolean; waiting?: boolean };

/** Play stays down, and lit, while the tape runs. */
function Key({ name, symbol, onPress, down, waiting }: KeyProps) {
  return (
    <button type="button" className="key" data-down={down} aria-busy={waiting} aria-label={name} title={name} onClick={onPress}>
      {symbol}
    </button>
  );
}
