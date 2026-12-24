import { useMemo, type CSSProperties } from "react";
import { Cassette, Spindles, shrink } from "./cassette/Cassette";
import { useSpindles } from "./cassette/spindles";
import { TAPE_NEAR, type Layout } from "./layout";
import { SIDE_SECONDS, player, usePlayer } from "./player/player";
import type { Shown } from "./useShown";

/** How often the tape tumbles through the air instead of simply turning over. */
const TUMBLE_CHANCE = 0.1;

const atStart = () => 0;

/** The cassette, large on the desk. The two spindles it sits on stay where they are when it goes. */
export function Deck({ shown: { tape, side, swap }, at, out }: { shown: Shown; at: Layout["cassette"]; out: boolean }) {
  const { tape: loaded, side: playingSide, coming, song, used, playing, loading, changing } = usePlayer();
  const spindles = useSpindles(changing);
  // Decided once, as each turn begins.
  const tumbles = useMemo(() => coming !== null && Math.random() < TUMBLE_CHANCE, [coming]);
  const here = tape.id === loaded.id && side === playingSide;
  return (
    <div className={coming ? `deck deck-open${tumbles ? " deck-tumble" : ""}` : "deck"} style={{ left: at.x, top: at.y, width: at.width, "--em": `${at.width / 42}px`, "--in": shrink(TAPE_NEAR) } as CSSProperties}>
      <Spindles left={spindles.left} right={spindles.right} />
      <div className={`slot swap-${swap}`}>
        <div className="lift">
          <div className="turn" style={{ "--plastic": tape.shell.plastic } as CSSProperties}>
            <Cassette
              key={`${tape.id}${side}`}
              tape={tape}
              side={side}
              back={coming?.side}
              ending={coming !== null || swap === "out"}
              // The song that crosses the half hour still fits on the side.
              duration={here ? Math.max(SIDE_SECONDS, used + (song?.seconds ?? 0)) : SIDE_SECONDS}
              moving={here && playing && !loading && !changing}
              position={here ? player.tapePosition : atStart}
              onTurn={spindles.onTurn}
              out={out}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
