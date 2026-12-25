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
  const { player, SWAP_MS } = await import("../src/player/player");
  player.start({ append: () => undefined } as unknown as HTMLElement);
  await vi.advanceTimersByTimeAsync(0);
  return { player, SWAP_MS };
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
  youtube(5);
  player.toggle();
  expect(calls.at(-1)).toBe("play");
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

it("opens with the tape coming in, and can already be played meanwhile", async () => {
  vi.stubGlobal("window", { ...window, matchMedia: () => ({ matches: false }) });
  const { player } = await open();
  expect(player.state).toMatchObject({ opening: true, changing: false });
  youtube(5);
  player.toggle();
  expect(calls.at(-1)).toBe("play");
  await vi.advanceTimersByTimeAsync(1000);
  expect(player.state).toMatchObject({ opening: false, playing: true });
});

it("plays through a short gap in the sound, and shows a long one", async () => {
  const { player } = await open();
  youtube(5);
  player.toggle();
  youtube(1);
  youtube(3);
  await vi.advanceTimersByTimeAsync(400);
  expect(player.state.loading).toBe(false);
  youtube(1);
  youtube(3);
  await vi.advanceTimersByTimeAsync(800);
  expect(player.state.loading).toBe(true);
  // Still coming in, so it isn't asked for again.
  const asked = calls.length;
  await vi.advanceTimersByTimeAsync(9000);
  expect(calls.slice(asked)).toEqual([]);
});

it("tries the backup, skips what won't play, and stops after five in a row", async () => {
  const { player } = await open();
  player.toggle();
  for (let i = 0; i < 10 && player.state.playing; i += 1) events.onError!({ data: 150 });
  expect(player.state.playing).toBe(false);
  expect(player.state.notice).toContain("several songs in a row");
});

it("changes tape and keeps playing, and the last tape chosen wins", async () => {
  const { player, SWAP_MS } = await open();
  player.toggle();
  youtube(1);
  player.insert("rock");
  await vi.advanceTimersByTimeAsync(SWAP_MS / 2);
  player.insert("punk");
  player.insert("study");
  await vi.advanceTimersByTimeAsync(SWAP_MS / 2);
  expect(player.state).toMatchObject({ tape: { id: "rock" }, arriving: { id: "study" }, changing: true });
  await vi.advanceTimersByTimeAsync(SWAP_MS);
  expect(player.state).toMatchObject({ changing: false, playing: true });
  expect(player.state.tape.id).toBe("study");
  expect(player.state.tape.songs).toContain(player.state.song);
  expect(player.state.list).toContain(player.state.song);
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

it("never repeats a song because tapes were changed, not even after a reload", async () => {
  let { player, SWAP_MS } = await open();
  const heard: string[] = [];
  for (let visit = 0; visit < 12; visit += 1) {
    if (visit === 6) player = (await open()).player;
    player.insert("rock");
    await vi.advanceTimersByTimeAsync(SWAP_MS);
    heard.push(player.state.song!.id);
    player.next();
    heard.push(player.state.song!.id);
    player.insert("punk");
    await vi.advanceTimersByTimeAsync(SWAP_MS);
  }
  expect(new Set(heard).size).toBe(24);
});

it("ignores the arrow keys while tapes change", async () => {
  const { player } = await open();
  player.toggle();
  youtube(1);
  player.insert(player.state.tape.id === "rock" ? "punk" : "rock");
  const asked = calls.length;
  player.seek(30);
  expect(calls).toHaveLength(asked);
});

it("says so when YouTube is blocked, however often Play is pressed", async () => {
  vi.stubGlobal("window", { ...window, YT: undefined });
  const scripts: { onerror?: () => void }[] = [];
  vi.stubGlobal("document", { createElement: () => ({}), head: { append: (script: object) => scripts.push(script) } });
  const { player } = await open();
  // The first script comes, but never the rest.
  player.toggle();
  await vi.advanceTimersByTimeAsync(9000);
  expect(player.state).toMatchObject({ loading: true, notice: "" });
  await vi.advanceTimersByTimeAsync(2000);
  expect(player.state.notice).toContain("YouTube didn't load");
  // Not even the first.
  scripts[0]!.onerror!();
  await vi.advanceTimersByTimeAsync(0);
  player.insert(player.state.tape.id === "rock" ? "punk" : "rock");
  await vi.advanceTimersByTimeAsync(5000);
  player.toggle();
  expect(player.state).toMatchObject({ playing: false, loading: false });
  expect(player.state.notice).toContain("YouTube didn't load");
});

it("remembers the tape, song and place", async () => {
  const { player, SWAP_MS } = await open();
  player.insert("roadtrip");
  await vi.advanceTimersByTimeAsync(SWAP_MS);
  player.seek(61);
  const { song } = player.state;
  const again = (await open()).player;
  expect(again.state).toMatchObject({ seconds: 61, playing: false });
  expect(again.state.tape.id).toBe("roadtrip");
  expect(again.state.song!.id).toBe(song!.id);
});

it("waits for YouTube when Play comes too early, and retries a stalled load", async () => {
  const { player } = await open();
  youtube(5);
  player.next();
  player.toggle();
  expect(calls.at(-1)).toMatch(/^cue/);
  youtube(5);
  expect(calls.at(-1)).toBe("play");
  const loads = () => calls.filter((call) => call.startsWith("load")).length;
  await vi.advanceTimersByTimeAsync(5600);
  expect(loads()).toBe(1);
  expect(player.state.notice).toBe("");
  await vi.advanceTimersByTimeAsync(8600);
  expect(player.state.notice).toContain("taking a long time");
  youtube(1);
  expect(player.state).toMatchObject({ playing: true, loading: false, notice: "" });
});

it("resumes a paused song where it was, without loading it again", async () => {
  const { player } = await open();
  youtube(5);
  player.toggle();
  youtube(1);
  player.toggle();
  youtube(2);
  player.toggle();
  expect(calls.at(-1)).toBe("play");
});

it("turns the tape over at the first song change after 30 minutes, counting skipped songs in full", async () => {
  const { player } = await open();
  const { FLIP_MS, SIDE_SECONDS } = await import("../src/player/player");
  youtube(5);
  player.toggle();
  youtube(1);
  const { list } = player.state;
  let gone = 0;
  while (gone + player.state.song!.seconds < SIDE_SECONDS) {
    gone += player.state.song!.seconds;
    player.next();
    expect(player.state).toMatchObject({ side: "A", used: gone, coming: null });
    expect(player.state.list).toEqual(list);
  }
  // This song crosses the half hour. It plays to its end first.
  youtube(1);
  time = player.state.song!.seconds - 1;
  await vi.advanceTimersByTimeAsync(3000);
  expect(player.state).toMatchObject({ side: "A", coming: null, playing: true });
  const last = player.state.song;
  expect(last).toBe(list.at(-1)); // the card and the turn agree
  const loads = calls.length;
  youtube(0);
  expect(player.state).toMatchObject({ side: "A", changing: true, song: last, coming: { side: "B" } });
  const next = player.state.coming!.song;
  expect(next).not.toBe(last);
  player.next(); // ignored while it turns
  await vi.advanceTimersByTimeAsync(FLIP_MS - 20);
  expect(player.state).toMatchObject({ side: "A", song: last });
  expect(calls.slice(loads).some((call) => call.startsWith("load"))).toBe(false);
  await vi.advanceTimersByTimeAsync(30);
  expect(player.state).toMatchObject({ side: "B", used: 0, song: next, coming: null, changing: false, playing: true });
  expect(calls.at(-1)).toBe(`load ${player.state.song!.video}`);
});

it("turns back to side A, winds back on Previous, and remembers the side", async () => {
  store.set("sidetape", JSON.stringify({ tape: "punk", side: "B", used: 1795 }));
  const { player } = await open();
  const { FLIP_MS } = await import("../src/player/player");
  expect(player.state).toMatchObject({ side: "B", used: 1795 });
  player.next();
  await vi.advanceTimersByTimeAsync(FLIP_MS);
  expect(player.state).toMatchObject({ side: "A", used: 0, playing: false });
  player.next();
  const { used } = player.state;
  expect(used).toBeGreaterThan(0);
  player.next();
  player.previous();
  expect(player.state.used).toBe(used);
  const { list } = player.state;
  expect((await open()).player.state).toMatchObject({ side: "A", used, list });
});

it("starts a newly inserted tape on side A, even in the middle of a turn", async () => {
  store.set("sidetape", JSON.stringify({ tape: "punk", side: "A", used: 1799 }));
  const { player, SWAP_MS } = await open();
  player.next();
  await vi.advanceTimersByTimeAsync(100);
  player.insert("rock");
  await vi.advanceTimersByTimeAsync(5000);
  expect(player.state).toMatchObject({ side: "A", used: 0, coming: null, changing: false });
  expect(player.state.tape.id).toBe("rock");
  expect(SWAP_MS).toBeLessThan(5000);
});

const LIST = "PLabcdefghijklmnop";
const own = (count: number, seconds = 200) => Array.from({ length: count }, (_, index) => ({ video: `v${index}`, title: `Song ${index}`, artist: "Someone", seconds }));
async function withAdded(count = 30, seconds = 200) {
  store.set("sidetape.tapes", JSON.stringify([{ list: LIST, name: "Mine", loud: 1, mood: "day", colour: 5, songs: own(count, seconds) }]));
  const opened = await open();
  return { ...opened, tapes: await import("../src/data/added") };
}

it("plays an added tape, which is still there next time, at the same song", async () => {
  const { player, SWAP_MS } = await withAdded();
  player.insert(`yt-${LIST}`);
  await vi.advanceTimersByTimeAsync(SWAP_MS);
  expect(player.state.tape.name).toBe("Mine");
  player.next();
  const { song } = player.state;
  const { player: again } = await open();
  expect(again.state).toMatchObject({ tape: { name: "Mine" }, song: { id: song!.id } });
});

it("changes the look and the lengths of the tape that's in without touching the song", async () => {
  const { player, SWAP_MS, tapes } = await withAdded(30, 0);
  player.insert(`yt-${LIST}`);
  // Another look while the cassette is still on its way.
  await vi.advanceTimersByTimeAsync(SWAP_MS / 2);
  tapes.restyle(`yt-${LIST}`, { loud: 2 });
  await vi.advanceTimersByTimeAsync(SWAP_MS / 2);
  expect(player.state.tape.wave.form).toBe("surf");
  const { song, list } = player.state;
  const before = calls.length;
  tapes.restyle(`yt-${LIST}`, { name: "Other", loud: 0 });
  expect(player.state).toMatchObject({ tape: { name: "Other", wave: { form: "curtain" } }, song: { id: song!.id } });
  tapes.put({ ...tapes.addedById(`yt-${LIST}`)!, songs: own(30, 600) });
  expect(player.state.song!.seconds).toBe(600);
  expect(player.state.list.map(({ id }) => id)).toEqual(list.slice(0, 3).map(({ id }) => id));
  expect(calls.length).toBe(before);
});

it("keeps the song that's on when the playlist has changed, and plays all the new ones", async () => {
  const { player, SWAP_MS, tapes } = await withAdded(5);
  player.insert(`yt-${LIST}`);
  await vi.advanceTimersByTimeAsync(SWAP_MS);
  const { song } = player.state;
  tapes.put({ ...tapes.addedById(`yt-${LIST}`)!, songs: own(8) });
  expect(player.state.song!.id).toBe(song!.id);
  expect(new Set(player.state.list.map(({ id }) => id)).size).toBe(8);
});

it("removes a tape, also the one that's in", async () => {
  const { player, SWAP_MS, tapes } = await withAdded();
  player.insert(`yt-${LIST}`);
  await vi.advanceTimersByTimeAsync(SWAP_MS);
  player.insert("");
  tapes.remove(`yt-${LIST}`);
  await vi.advanceTimersByTimeAsync(SWAP_MS);
  expect(player.state.tape.id).toBe("shoegaze");
  player.next();
  expect(store.get("sidetape")).not.toContain(LIST);
  expect(store.get("sidetape.tapes")).toBe("[]");
});

it("takes away any of the six, also for the next visit, and puts it back", async () => {
  const { player, SWAP_MS } = await open();
  const tapes = await import("../src/data/added");
  const ids = () => tapes.allTapes().map((tape) => tape.id);
  player.insert("punk");
  await vi.advanceTimersByTimeAsync(SWAP_MS);
  player.insert("rock");
  tapes.remove("punk");
  await vi.advanceTimersByTimeAsync(SWAP_MS);
  expect(player.state.tape.id).toBe("rock");
  expect(ids()).not.toContain("punk");
  tapes.remove("shoegaze");
  await open();
  const again = await import("../src/data/added");
  expect(again.allTapes().map((tape) => tape.id)).toEqual(["alt", "rock", "study", "roadtrip"]);
  expect(again.tapeById("punk").id).toBe("alt");
  again.putBack("punk");
  expect(again.allTapes().map((tape) => tape.id)).toEqual(["punk", "alt", "rock", "study", "roadtrip"]);
  expect(again.removedTapes().map((tape) => tape.id)).toEqual(["shoegaze"]);
});
