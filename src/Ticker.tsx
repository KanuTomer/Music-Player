import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";

const SPEED = 42; // pixels per second
const HOLD = 0.14; // share of each round spent still at the start, so it can be read

/** One line of text. If it doesn't fit, it runs round in a loop, as on a car stereo. */
export function Ticker({ text }: { text: string }) {
  const box = useRef<HTMLSpanElement>(null);
  const copy = useRef<HTMLSpanElement>(null);
  const [round, setRound] = useState(0); // seconds for one round, 0 when it fits

  useLayoutEffect(() => {
    const measure = () => {
      const width = copy.current!.offsetWidth;
      setRound(width > box.current!.clientWidth + 1 ? width / SPEED / (1 - HOLD) : 0);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box.current!);
    observer.observe(copy.current!); // its font may arrive late
    return () => observer.disconnect();
  }, [text]);

  return (
    <span ref={box} className={round ? "ticker ticker-running" : "ticker"} title={round ? text : undefined}>
      <span key={text} className="ticker-loop" style={{ "--round": `${round.toFixed(2)}s` } as CSSProperties}>
        <span ref={copy}>{text}</span>
        {round > 0 && <span aria-hidden="true">{text}</span>}
      </span>
    </span>
  );
}
