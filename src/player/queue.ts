export type Queue = { order: number[]; at: number };

type Random = () => number;

function shuffled(size: number, random: Random) {
  const order = Array.from({ length: size }, (_, index) => index);
  for (let i = size - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return order;
}

/** A shuffled play order over `size` songs. `first`, if given, is where it starts. */
export function makeQueue(size: number, first?: number, random: Random = Math.random): Queue {
  const order = shuffled(size, random);
  if (first !== undefined) {
    const from = order.indexOf(first);
    if (from > 0) [order[0], order[from]] = [order[from]!, order[0]!];
  }
  return { order, at: 0 };
}

/** Moves on. Every song plays once before any repeats, and a new round never opens with the last one. */
export function advance(queue: Queue, random: Random = Math.random): Queue {
  if (queue.at + 1 < queue.order.length) return { ...queue, at: queue.at + 1 };
  const last = queue.order[queue.at];
  const order = shuffled(queue.order.length, random);
  if (order.length > 1 && order[0] === last) order.push(order.shift()!);
  return { order, at: 0 };
}

export function goBack(queue: Queue): Queue {
  return { ...queue, at: Math.max(0, queue.at - 1) };
}

export const MAX_FAILURES = 5;

/** What to do when YouTube refuses a video. `failures` counts songs in a row, this one included. */
export function afterFailure(hasBackup: boolean, onBackup: boolean, failures: number) {
  if (hasBackup && !onBackup) return "backup" as const;
  return failures >= MAX_FAILURES ? ("stop" as const) : ("skip" as const);
}
