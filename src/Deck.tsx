import { useMemo, type CSSProperties } from "react";
import { Cassette, Spindles } from "./cassette/Cassette";
import { useSpindles } from "./cassette/spindles";
import type { Layout } from "./layout";
import { SIDE_SECONDS, player, usePlayer } from "./player/player";
import type { Shown } from "./useShown";

/** How often the tape tumbles through the air instead of simply turning over. */
const TUMBLE_CHANCE = 0.1;

const atStart = () => 0;

/** The cassette, large on the desk. The two spindles it sits on stay where they are when it goes. */
export function Deck({ shown: { tape, side, swap }, at }: { shown: Shown; at: Layout["cassette"] }) {
  const { tape: loaded, side: playingSide, coming, song, used, playing, loading, changing } = usePlayer();
  const spindles = useSpindles(changing);
  // Decided once, as each turn begins.
  const tumbles = useMemo(() => coming !== null && Math.random() < TUMBLE_CHANCE, [coming]);
  const here = tape.id === loaded.id && side === playingSide;
  return (
    <div className={coming ? `deck deck-open${tumbles ? " deck-tumble" : ""}` : "deck"} style={{ left: at.x, top: at.y, width: at.width, "--em": `${at.width / 42}px` } as CSSProperties}>
      <Spindles left={spindles.left} right={spindles.right} />
      <div className={`slot swap-${swap}`}>
        <div className="lift">
          <div className="turn" style={{ "--plastic": tape.shell.plastic } as CSSProperties}>
            <div className="face">
              <Cassette
                key={`${tape.id}${side}`}
                tape={tape}
                side={side}
                // The song that crosses the half hour still fits on the side.
                duration={here ? Math.max(SIDE_SECONDS, used + (song?.seconds ?? 0)) : SIDE_SECONDS}
                moving={here && playing && !loading && !changing}
                position={here ? player.tapePosition : atStart}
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
  );
}
