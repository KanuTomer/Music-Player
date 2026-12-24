// Both last about half a second.
const files = { tape: "/sounds/insert.wav", rewind: "/sounds/rewind.wav" };
const loaded = new Map<string, HTMLAudioElement>();

export function playSound(name: keyof typeof files) {
  let audio = loaded.get(name);
  if (!audio) loaded.set(name, (audio = new Audio(files[name])));
  audio.volume = 0.55;
  audio.currentTime = 0;
  // A browser may refuse sound before the first click. The song itself is unaffected.
  audio.play().catch(() => undefined);
}
