import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Ticker } from "./Ticker";
import { Cassette } from "./cassette/Cassette";
import { NextSymbol, PauseSymbol, PlaySymbol, PreviousSymbol } from "./icons";
import { SIDE_SECONDS, TAPES, player, usePlayer } from "./player/player";
import { canListen, listen, type Live } from "./wave/live";
import { Wave } from "./wave/Wave";

const atStart = () => 0;

export function App() {
  const state = usePlayer();
  const { tape, song, coming, playing, loading, changing, volume } = state;
  const youtube = useRef<HTMLDivElement>(null);
  const deck = useRef<HTMLDivElement>(null);
  const live = useRef<Live | null>(null);
  const [listening, setListening] = useState(false);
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

  const toggleLive = async () => {
    if (live.current) return live.current.stop();
    try {
      const started = await listen(() => {
        live.current = null;
        setListening(false);
      });
      if (!started) return player.notify('No sound was shared. Try again with "Also share tab audio" on.');
      live.current = started;
      setListening(true);
      player.notify("");
    } catch (error) {
      // Closing the prompt is a choice, not a fault.
      if ((error as DOMException).name !== "NotAllowedError") player.notify("This browser couldn't share the tab's sound.");
    }
  };

  return (
    <div style={{ "--light": tape.light[0] } as CSSProperties}>
      <div ref={youtube} className="youtube" aria-hidden="true" inert />
      <Wave deck={deck} floor={rack} live={live} />
      <main className="stage">
        <section ref={deck} className="machine" aria-label="Cassette player">
          <header className="plate">
            <h1>Sidetape</h1>
            <p>Stereo cassette player</p>
          </header>

          <div className="door">
            <div className={coming ? "well well-open" : "well"}>
              <div className={changing && !coming ? "tape tape-out" : "tape"} key={tape.id}>
                <div className="lift">
                  <div className="turn" style={{ "--plastic": tape.shell.plastic } as CSSProperties}>
                    <div className="face">
                      <Cassette
                        key={state.side}
                        tape={tape}
                        side={state.side}
                        title={song?.title ?? ""}
                        artist={song?.artist ?? ""}
                        // The song that crosses the half hour still fits on the side.
                        duration={Math.max(SIDE_SECONDS, state.used + (song?.seconds ?? 0))}
                        moving={playing && !loading && !changing}
                        position={player.tapePosition}
                      />
                    </div>
                    {coming && (
                      <>
                        {[1, 2, 3, 4, 5].map((layer) => (
                          <i key={layer} className="slab" style={{ "--layer": layer } as CSSProperties} />
                        ))}
                        <i className="edge edge-top" />
                        <i className="edge edge-bottom" />
                        <i className="edge edge-left" />
                        <i className="edge edge-right" />
                        <div className="face face-back">
                          <Cassette tape={tape} side={coming.side} title={coming.song?.title ?? ""} artist={coming.song?.artist ?? ""} duration={SIDE_SECONDS} moving={false} position={atStart} />
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="panel">
            <div className="display">
              <div className="song">
                <p className="song-title">
                  <Ticker text={song?.title ?? "This tape is empty"} />
                </p>
                <p className="song-artist" role="status">
                  <Ticker text={state.notice || (song?.artist ?? "")} />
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
              {canListen() && (
                <button type="button" className="switch" role="switch" aria-checked={listening} title="Share this tab's sound so the wave follows the real music" onClick={toggleLive}>
                  Listen live
                  <span className="switch-slot" />
                </button>
              )}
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
