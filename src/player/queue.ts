export type Queue = { order: number[]; at: number };

type Random = () => number;

const upTo = (size: number) => Array.from({ length: size }, (_, index) => index);

export function shuffled<T>(songs: T[], random: Random = Math.random) {
  const order = [...songs];
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return order;
}

/** A shuffled play order over `size` songs. `first`, if given, is where it starts. */
export function makeQueue(size: number, first?: number, random: Random = Math.random): Queue {
  const order = shuffled(upTo(size), random);
  if (first !== undefined) {
    const from = order.indexOf(first);
    if (from > 0) [order[0], order[from]] = [order[from]!, order[0]!];
  }
  return { order, at: 0 };
}

/** Moves on. Every song plays once before any repeats, and those heard last don't open the new round. */
export function advance(queue: Queue, random: Random = Math.random): Queue {
  const { order, at } = queue;
  if (at + 1 < order.length) return { order, at: at + 1 };
  // The last third to have played stays out of the first third.
  const third = Math.max(1, Math.floor(order.length / 3));
  const older = shuffled(order.slice(0, -third), random);
  return { order: [...older.slice(0, third), ...shuffled([...older.slice(third), ...order.slice(-third)], random)], at: 0 };
}

/** Goes on with a tape that was out for a while: only with songs it hasn't played yet, in a new order. */
export function comeBack({ order, at }: Queue, random: Random = Math.random): Queue {
  return advance({ order: [...order.slice(0, at + 1), ...shuffled(order.slice(at + 1), random)], at }, random);
}

export function goBack(queue: Queue): Queue {
  return { ...queue, at: Math.max(0, queue.at - 1) };
}

/**
 * The songs on the side being played, as places in `seconds`: those that make up what is already
 * `used`, the current one, and those to come until the side is full.
 */
export function sideOf({ order, at }: Queue, seconds: number[], used: number, full: number) {
  let from = at;
  let behind = used;
  while (from > 0 && seconds[order[from - 1]!]! <= behind) behind -= seconds[order[(from -= 1)]!]!;
  let to = at;
  for (let total = used; to < order.length && (to === at || total < full); to += 1) total += seconds[order[to]!]!;
  return order.slice(from, to);
}

/** A saved play order, if it still fits the tape and, where that is known, stands at the saved song. */
export function restoreQueue(saved: unknown, size: number, current?: number): Queue | undefined {
  const { order, at } = (saved ?? {}) as Partial<Queue>;
  if (!Array.isArray(order) || order.length !== size || order[at!] === undefined || (current !== undefined && order[at!] !== current)) return undefined;
  return new Set(order).size === size && order.every((place) => Number.isInteger(place) && place >= 0 && place < size) ? { order, at: at! } : undefined;
}

const MAX_FAILURES = 5;

/** What to do when YouTube refuses a video. `failures` counts songs in a row, this one included. */
export function afterFailure(hasBackup: boolean, onBackup: boolean, failures: number) {
  if (hasBackup && !onBackup) return "backup" as const;
  return failures >= MAX_FAILURES ? ("stop" as const) : ("skip" as const);
}
