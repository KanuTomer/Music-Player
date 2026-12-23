// The symbols printed on tape players.
const symbol = (path: string) => (
  <svg viewBox="0 0 28 14" className="symbol" fill="currentColor" aria-hidden="true">
    <path d={path} />
  </svg>
);

export const PlaySymbol = symbol("M8 0 L21 7 L8 14 Z");
export const PauseSymbol = symbol("M8 0 H12 V14 H8 Z M16 0 H20 V14 H16 Z");
export const NextSymbol = symbol("M2 0 L13 7 L2 14 Z M12 0 L23 7 L12 14 Z M23 0 H26 V14 H23 Z");
export const PreviousSymbol = symbol("M26 0 L15 7 L26 14 Z M16 0 L5 7 L16 14 Z M2 0 H5 V14 H2 Z");
