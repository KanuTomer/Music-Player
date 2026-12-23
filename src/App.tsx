import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { Cassette } from "./cassette/Cassette";
import { NextSymbol, PauseSymbol, PlaySymbol, PreviousSymbol } from "./icons";
import { TAPES, player, usePlayer } from "./player/player";
import { Wave } from "./wave/Wave";

export function App() {
  const state = usePlayer();
  const { tape, song, playing, loading, changing, volume } = state;
  const youtube = useRef<HTMLDivElement>(null);
  const deck = useRef<HTMLDivElement>(null);
  const rack = useRef<HTMLDivElement>(null);

  useEffect(() => {
    player.start(youtube.current!);
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if ((event.target as HTMLElement).closest("button, input")) return;
      if (event.key === " ") player.toggle();
      else if (event.key === "ArrowRight") player.seek(player.state.seconds + 5);
      else if (event.key === "ArrowLeft") player.seek(player.state.seconds - 5);
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    document.title = song && playing ? `${song.title} by ${song.artist}` : "Sidetape";
  }, [song, playing]);

  return (
    <div style={{ "--light": tape.light[0] } as CSSProperties}>
      <div ref={youtube} className="youtube" aria-hidden="true" inert />
      <Wave deck={deck} floor={rack} />
      <main className="stage">
        <section ref={deck} className="machine" aria-label="Cassette player">
          <header className="plate">
            <h1>Sidetape</h1>
            <p>Stereo cassette player</p>
          </header>

          <div className="door">
            <div className="well">
              <div className={changing ? "tape tape-out" : "tape"} key={tape.id}>
                <Cassette
                  tape={tape}
                  title={song?.title ?? ""}
                  artist={song?.artist ?? ""}
                  duration={song?.seconds ?? 0}
                  moving={playing && !loading && !changing}
                  position={player.position}
                />
              </div>
            </div>
          </div>

          <div className="panel">
            <div className="display">
              <div className="song">
                <p className="song-title">{song?.title ?? "This tape is empty"}</p>
                <p className="song-artist" role="status">
                  {state.notice || song?.artist}
                </p>
              </div>
              <p className="loading" role="status">
                {loading && (
                  <span>
                    Loading
                    <i />
                    <i />
                    <i />
                    <i />
                    <i />
                  </span>
                )}
              </p>
            </div>

            <div className="keys">
              <Key name="Previous" onPress={player.previous} symbol={PreviousSymbol} />
              <Key name={playing ? "Pause" : "Play"} down={playing} waiting={loading} onPress={player.toggle} symbol={playing ? PauseSymbol : PlaySymbol} />
              <Key name="Next" onPress={player.next} symbol={NextSymbol} />
            </div>

            <div className="settings">
              <label className="volume">
                <span>Volume</span>
                <input type="range" className="slide" min={0} max={100} value={volume} onChange={(event) => player.setVolume(Number(event.target.value))} />
              </label>
            </div>
          </div>
        </section>

        <nav ref={rack} className="rack" aria-label="Tapes">
          {TAPES.map((each) => (
            <button
              key={each.id}
              type="button"
              className="case"
              aria-pressed={each.id === tape.id}
              style={{ "--plastic": each.shell.plastic, "--print": each.shell.print, "--stripe": each.shell.stripe } as CSSProperties}
              onClick={() => player.insert(each.id)}
            >
              {each.name}
            </button>
          ))}
        </nav>
      </main>
    </div>
  );
}

type KeyProps = { name: string; symbol: ReactNode; onPress: () => void; down?: boolean; waiting?: boolean };

/** A piano key. Play stays down while the tape runs, with its lamp lit. */
function Key({ name, symbol, onPress, down, waiting }: KeyProps) {
  return (
    <button type="button" className="key" data-down={down} aria-busy={waiting} onClick={onPress}>
      <span className="key-name">
        {down !== undefined && <i className="lamp" />}
        {name}
      </span>
      <span className="key-cap">{symbol}</span>
    </button>
  );
}
