import { afterEach, beforeEach, expect, it, vi } from "vitest";

// Runs the real player against a stand-in for YouTube.
const calls: string[] = [];
let events: Record<string, (event: { data: number }) => void> = {};
let time = 0;
let youtubeState = 5;
const store = new Map<string, string>();

class FakeYouTube {
  constructor(_: unknown, options: { events: typeof events }) {
    events = options.events;
    queueMicrotask(() => events.onReady!({ data: 0 }));
  }
  loadVideoById = ({ videoId }: { videoId: string }) => void calls.push(`load ${videoId}`);
  cueVideoById = ({ videoId, startSeconds }: { videoId: string; startSeconds: number }) => void calls.push(`cue ${videoId} ${startSeconds}`);
  playVideo = () => void calls.push("play");
  pauseVideo = () => void calls.push("pause");
  seekTo = (seconds: number) => void calls.push(`seek ${seconds}`);
  setVolume = () => undefined;
  unMute = () => undefined;
  getCurrentTime = () => time;
  getDuration = () => 200;
  getPlayerState = () => youtubeState;
}

const youtube = (state: number) => {
  youtubeState = state;
  events.onStateChange!({ data: state });
};

async function open() {
  vi.resetModules();
  calls.length = 0;
  const { player, EJECT_MS } = await import("../src/player/player");
  player.start({ replaceChildren: () => undefined } as unknown as HTMLElement);
  await vi.advanceTimersByTimeAsync(0);
  return { player, EJECT_MS };
}

beforeEach(() => {
  vi.useFakeTimers();
  store.clear();
  time = 0;
  const timers = { setTimeout, setInterval, clearTimeout };
  vi.stubGlobal("window", { YT: { Player: FakeYouTube }, addEventListener: () => undefined, location: { origin: "http://localhost" }, ...timers });
  vi.stubGlobal("document", { createElement: () => ({}) });
  vi.stubGlobal("localStorage", { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => store.set(key, value) });
  vi.stubGlobal("Audio", class { play = () => Promise.resolve(); });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("starts silent, then plays, follows the time and moves on when a song ends", async () => {
  const { player } = await open();
  expect(player.state).toMatchObject({ playing: false });
  expect(calls).toEqual([`cue ${player.state.song!.video} 0`]);
  player.toggle();
  expect(player.state.loading).toBe(true);
  youtube(1);
  time = 42;
  await vi.advanceTimersByTimeAsync(300);
  expect(player.state).toMatchObject({ playing: true, loading: false, seconds: 42, duration: 200 });
  const first = player.state.song;
  youtube(0);
  expect(player.state.song).not.toBe(first);
  expect(calls.at(-1)).toBe(`load ${player.state.song!.video}`);
});

it("tries the backup, skips what won't play, and stops after five in a row", async () => {
  const { player } = await open();
  player.toggle();
  for (let i = 0; i < 10 && player.state.playing; i += 1) events.onError!({ data: 150 });
  expect(player.state.playing).toBe(false);
  expect(player.state.notice).toContain("several songs in a row");
});

it("changes tape and keeps playing, and the last tape chosen wins", async () => {
  const { player, EJECT_MS } = await open();
  player.toggle();
  youtube(1);
  player.insert("rock");
  await vi.advanceTimersByTimeAsync(EJECT_MS / 2);
  player.insert("study");
  await vi.advanceTimersByTimeAsync(EJECT_MS);
  expect(player.state).toMatchObject({ changing: false, playing: true });
  expect(player.state.tape.id).toBe("study");
  expect(player.state.tape.songs).toContain(player.state.song);
});

it("doesn't start the music when seeking while paused", async () => {
  const { player } = await open();
  player.seek(30);
  expect(calls.at(-1)).toBe(`cue ${player.state.song!.video} 30`);
  expect(calls.some((call) => call.startsWith("seek"))).toBe(false);
});

it("follows a media key that pauses and resumes YouTube", async () => {
  const { player } = await open();
  player.toggle();
  youtube(1);
  youtube(2);
  await vi.advanceTimersByTimeAsync(500);
  expect(player.state.playing).toBe(false);
  youtube(1);
  expect(player.state.playing).toBe(true);
});

it("remembers the tape, song, place and volume", async () => {
  const { player, EJECT_MS } = await open();
  player.insert("roadtrip");
  await vi.advanceTimersByTimeAsync(EJECT_MS);
  player.seek(61);
  player.setVolume(35);
  const { song } = player.state;
  const again = (await open()).player;
  expect(again.state).toMatchObject({ seconds: 61, volume: 35, playing: false });
  expect(again.state.tape.id).toBe("roadtrip");
  expect(again.state.song!.id).toBe(song!.id);
});
