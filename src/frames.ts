type Task = (now: number) => void;

const tasks = new Set<Task>();
const LEAST_MS = 10.5; // on a 120 Hz screen every other picture is enough
let last = 0;
let frame = 0;

function step(now: number) {
  frame = requestAnimationFrame(step);
  if (now - last < LEAST_MS) return;
  last = now;
  for (const task of tasks) task(now);
}

/**
 * Runs `task` for every picture, until what this returns is called. Everything that moves shares
 * this clock, so the screen is put together once for all of it.
 */
export function onFrame(task: Task) {
  tasks.add(task);
  if (tasks.size === 1) frame = requestAnimationFrame(step);
  return () => {
    tasks.delete(task);
    if (!tasks.size) cancelAnimationFrame(frame);
  };
}
