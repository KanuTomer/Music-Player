import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createYouTube } from "../src/player/youtube";

// Two stand-ins for YouTube's player, told apart by number.
class Deck {
  calls: string[] = [];
  state = -1;
  constructor(
    _: unknown,
    public options: { events: Record<string, (event: { data: number }) => void> },
  ) {
    decks.push(this);
    queueMicrotask(() => options.events.onReady!({ data: 0 }));
  }
  loadVideoById = ({ videoId }: { videoId: string }) => void this.calls.push(`load ${videoId}`);
  cueVideoById = ({ videoId }: { videoId: string }) => void this.calls.push(`cue ${videoId}`);
  playVideo = () => void this.calls.push("play");
  pauseVideo = () => void this.calls.push("pause");
  seekTo = (seconds: number) => void this.calls.push(`seek ${seconds}`);
  mute = () => void this.calls.push("mute");
  unMute = () => void this.calls.push("unmute");
  setVolume = () => undefined;
  getCurrentTime = () => 0;
  getDuration = () => 200;
  getPlayerState = () => this.state;
  is(state: number) {
    this.state = state;
    this.options.events.onStateChange!({ data: state });
  }
}

let decks: Deck[] = [];
const events = { onState: vi.fn(), onError: vi.fn(), onBlocked: vi.fn() };

async function open(mouse = true) {
  vi.stubGlobal("window", { YT: { Player: Deck }, location: { origin: "http://localhost" }, matchMedia: () => ({ matches: mouse }), setTimeout, clearTimeout });
  vi.stubGlobal("document", { createElement: () => ({}) });
  return createYouTube({ append: () => undefined } as unknown as HTMLElement, events);
}

beforeEach(() => {
  vi.useFakeTimers();
  decks = [];
  vi.clearAllMocks();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("fetches the next song without a sound, and starts it at once when its turn comes", async () => {
  const player = await open();
  player.loadVideoById({ videoId: "one" });
  player.prepare("two");
  player.prepare("two");
  await vi.advanceTimersByTimeAsync(0);
  const [first, second] = decks as [Deck, Deck];
  expect(second.calls).toEqual(["mute", "load two"]);
  second.is(3);
  second.is(1);
  expect(second.calls.at(-1)).toBe("pause");
  expect(events.onState).not.toHaveBeenCalled(); // the page never hears of it
  player.loadVideoById({ videoId: "two", startSeconds: 0 });
  expect(first.calls).toEqual(["load one", "pause"]);
  expect(second.calls.slice(-2)).toEqual(["unmute", "play"]);
  second.is(1);
  expect(events.onState).toHaveBeenLastCalledWith("playing");
  first.is(2);
  expect(events.onState).toHaveBeenCalledTimes(1);
  // And back again for the one after.
  player.prepare("three");
  expect(first.calls.slice(-2)).toEqual(["mute", "load three"]);
  await vi.advanceTimersByTimeAsync(5000);
  expect(decks).toHaveLength(2);
});

it("loads as usual when another song is chosen, or the next isn't here yet", async () => {
  const player = await open();
  player.prepare("two");
  await vi.advanceTimersByTimeAsync(0);
  player.loadVideoById({ videoId: "two" });
  player.loadVideoById({ videoId: "nine" });
  expect(decks[0]!.calls).toEqual(["load two", "load nine"]);
});

it("doesn't ask again for a song YouTube refuses, and says nothing of it", async () => {
  const player = await open();
  player.prepare("two");
  await vi.advanceTimersByTimeAsync(0);
  decks[1]!.options.events.onError!({ data: 150 });
  player.prepare("two");
  expect(events.onError).not.toHaveBeenCalled();
  expect(decks[1]!.calls).toEqual(["mute", "load two"]);
});

it("goes back to the first player for good where the browser keeps the second one quiet", async () => {
  const player = await open();
  player.prepare("two");
  await vi.advanceTimersByTimeAsync(0);
  decks[1]!.is(1);
  player.loadVideoById({ videoId: "two" });
  decks[1]!.state = 2;
  await vi.advanceTimersByTimeAsync(2600);
  expect(decks[0]!.calls.at(-1)).toBe("load two");
  player.prepare("three");
  expect(decks[1]!.calls).not.toContain("load three");
});

it("opens only one spare player, however quickly songs are skipped", async () => {
  const player = await open();
  player.prepare("two");
  player.prepare("three");
  await vi.advanceTimersByTimeAsync(0);
  expect(decks).toHaveLength(2);
  expect(decks[1]!.calls).toEqual(["mute", "load three"]);
});

it("uses one player on a phone", async () => {
  const player = await open(false);
  player.prepare("two");
  await vi.advanceTimersByTimeAsync(0);
  expect(decks).toHaveLength(1);
});
