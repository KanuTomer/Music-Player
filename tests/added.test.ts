import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { COLOURS, MOST, NAME_LENGTH, asTape, firstColour, fromLink, inMood, labelled, readAdded, readRemoved, toLink, type Added } from "../src/data/added";
import { TAPES } from "../src/data/tapes";
import { listIn, measure, readPlaylist, tidy } from "../src/player/playlist";

const LIST = "PLabcdefghijklmnop";
const track = (video: string, seconds = 200) => ({ video, title: `Song ${video}`, artist: "Someone", seconds });
const added = (change: Partial<Added> = {}): Added => ({ list: LIST, name: "Night drive", loud: 1, mood: "night", colour: 2, songs: [track("a"), track("b", 0)], ...change });

describe("added tapes", () => {
  it("get each of the six waves from the two answers", () => {
    const forms = ([0, 1, 2] as const).flatMap((loud) => (["night", "day"] as const).map((mood) => asTape(added({ loud, mood })).wave.form));
    expect(new Set(forms).size).toBe(6);
  });
  it("count a song of unknown length as a usual one, and know a song from the six again", () => {
    const known = TAPES[0]!.songs.find((song) => song.levels)!;
    const { songs } = asTape(added({ songs: [track("b", 0), track(known.video)] }));
    expect(songs[0]).toMatchObject({ id: "b", seconds: 240, bpm: 0 });
    expect(songs[1]).toMatchObject({ ...known, id: known.video });
  });
  it("start in a colour of their mood that no other has, as long as there is one", () => {
    const first = firstColour(LIST, "day", []);
    expect(first).toBeGreaterThanOrEqual(COLOURS.length / 2);
    expect(firstColour(LIST, "day", [{ colour: first }])).not.toBe(first);
    expect(firstColour(LIST, "day", COLOURS.map((_, colour) => ({ colour })))).toBe(first);
    expect(inMood(inMood(added(), "day"), "night").colour).toBe(added().colour);
  });
  it("have names that fit the label", () => {
    expect(labelled("  Short   one ")).toBe("Short one");
    expect(labelled("The very best songs of the whole summer")).toBe("The very best songs of the");
    expect([...labelled("गाने".repeat(20))].length).toBe(NAME_LENGTH);
  });
  it("come back as they were saved, and leave out what is broken", () => {
    expect(readAdded(JSON.stringify([added()]))).toEqual([added()]);
    for (const text of [null, "", "{", "{}", "[1, null]", '[{"list":"x","songs":[]}]']) expect(readAdded(text)).toEqual([]);
    const odd = readAdded(JSON.stringify([{ ...added(), loud: 9, mood: 3, colour: 99, songs: [null, { video: 1 }, track("a")] }]));
    expect(odd).toEqual([{ ...added(), loud: 1, mood: "day", colour: 4, songs: [track("a")] }]);
    expect(readAdded(JSON.stringify(Array.from({ length: 20 }, () => added())))).toHaveLength(MOST);
  });
  it("leave the six in place unless one was really taken away", () => {
    for (const text of [null, "{", "{}", '["nothing", 3]']) expect(readRemoved(text)).toEqual([]);
    expect(readRemoved('["rock", "punk", "rock"]')).toEqual(["punk", "rock"]);
  });
  it("travel in a link", () => {
    const tape = added({ name: "Été & गाने #1" });
    const { songs: _, ...rest } = tape;
    expect(fromLink(`#${toLink(tape)}`)).toEqual(rest);
    expect(fromLink("")).toBeNull();
    expect(fromLink("#tape=<script>")).toBeNull();
    expect(fromLink(`#tape=${LIST}&colour=-1&loud=x`)).toMatchObject({ loud: 1, mood: "day", colour: 4, name: "" });
  });
});

describe("links to playlists", () => {
  it.each([
    [`https://www.youtube.com/playlist?list=${LIST}`, LIST],
    [`https://music.youtube.com/playlist?list=${LIST}&si=xyz`, LIST],
    [`  m.youtube.com/watch?v=dQw4w9WgXcQ&list=${LIST}&index=3 `, LIST],
    [`https://youtu.be/dQw4w9WgXcQ?list=${LIST}`, LIST],
    [LIST, LIST],
    ["https://www.youtube.com/watch?v=dQw4w9WgXcQ", null],
    [`https://notyoutube.com/playlist?list=${LIST}`, null],
    [`https://youtube.com.evil.example/playlist?list=${LIST}`, null],
    ["https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M", null],
    ["hello", null],
    ["", null],
  ])("%s", (link, list) => expect(listIn(link)).toBe(list));
});

describe("names of songs", () => {
  it.each([
    ["Vapour Trail (2001 Remaster)", "Ride - Topic", "Vapour Trail (2001 Remaster)", "Ride"],
    ["Wham! - Last Christmas (Official Video)", "WhamVEVO", "Last Christmas", "Wham!"],
    ["Roar (Official)", "KatyPerryVEVO", "Roar", "Katy Perry"],
    ["Dilbar - Raat | Movie | Singer | T-Series", "T-Series", "Raat", "Dilbar"],
    ["Kun Faya Kun | Rockstar | A.R. Rahman", "T-Series", "Kun Faya Kun", "T-Series"],
    ["Last Song - Some Band", "Some Band", "Last Song", "Some Band"],
    ["KATSEYE (캣츠아이) \"Gnarly\" Official MV", "HYBE LABELS", "Gnarly", "KATSEYE (캣츠아이)"],
    ["Blinding Lights [Official Music Video] [4K]", "The Weeknd", "Blinding Lights", "The Weeknd"],
    ["✓ Nach Bindani", "VATS RECORDS", "Nach Bindani", "VATS RECORDS"],
    ["गुज़ारिश", "सारेगामा", "गुज़ारिश", "सारेगामा"],
    ["(Official Video)", "Someone", "(Official Video)", "Someone"],
    ["Raja Ji - Video", "Wave Music", "Raja Ji", "Wave Music"],
    ["Self-Control", "Frank Ocean", "Self-Control", "Frank Ocean"],
  ])("%s, by %s", (video, channel, title, artist) => expect(tidy(video, channel)).toEqual({ title, artist }));
});

describe("reading a playlist", () => {
  let videos: string[] | null = [];
  const closed = vi.fn();
  class Fake {
    now = "";
    constructor(
      _: unknown,
      private options: { events: Record<string, (event: { data: number }) => void> },
    ) {
      queueMicrotask(() => options.events.onReady!({ data: 0 }));
    }
    mute = () => undefined;
    cuePlaylist = () => undefined;
    getPlaylist = () => videos;
    cueVideoById = ({ videoId }: { videoId: string }) => {
      this.now = videoId;
      if (videoId === "blocked") setTimeout(() => this.options.events.onError!({ data: 150 }), 5);
      else if (videoId !== "silent") setTimeout(() => this.options.events.onStateChange!({ data: 5 }), 5);
    };
    getDuration = () => (this.now === "blocked" || this.now === "silent" ? 0 : 180.4);
  }
  beforeEach(() => {
    vi.useFakeTimers();
    closed.mockClear();
    const element = () => ({ append: () => undefined, remove: closed });
    vi.stubGlobal("window", { YT: { Player: Fake }, location: { origin: "http://localhost" } });
    vi.stubGlobal("document", { createElement: element, body: element() });
    vi.stubGlobal("fetch", (url: string) => {
      const about = decodeURIComponent(url.split("url=")[1]!);
      return Promise.resolve(about.includes("gone") ? { ok: false, status: 401 } : { ok: true, json: () => Promise.resolve({ title: about.includes("playlist") ? "My mix" : "One - Two", author_name: "One" }) });
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("gives each song once, without those other sites may not play, and the first lengths", async () => {
    videos = ["a", "b", "a", "gone", "c"];
    const tell = vi.fn();
    const reading = readPlaylist(LIST, tell, new AbortController().signal, 300);
    await vi.runAllTimersAsync();
    const song = { title: "Two", artist: "One" };
    const { name, songs } = await reading;
    expect(name).toBe("My mix");
    expect(songs.map((each) => each.video).sort()).toEqual(["a", "b", "c"]);
    expect(songs.map(({ video: _, ...rest }) => rest)).toEqual([180, 180, 0].map((seconds) => ({ seconds, ...song })));
    expect(tell).toHaveBeenCalledWith(4);
    expect(closed).toHaveBeenCalledOnce();
  });
  it("says so when there is nothing to see, and cleans up", async () => {
    videos = null;
    const reading = readPlaylist(LIST, () => undefined, new AbortController().signal, 300).catch((error: Error) => error.message);
    await vi.runAllTimersAsync();
    expect(await reading).toMatch(/private/);
    expect(closed).toHaveBeenCalledOnce();
  });
  it("stops when it is no longer wanted", async () => {
    videos = ["a"];
    const stop = new AbortController();
    const reading = readPlaylist(LIST, () => stop.abort(), stop.signal, 300).catch(() => "stopped");
    await vi.runAllTimersAsync();
    expect(await reading).toBe("stopped");
    expect(closed).toHaveBeenCalledOnce();
  });
  it("finds the lengths that are missing, also when YouTube won't say", async () => {
    const take = vi.fn(() => true);
    const done = measure([track("known", 99), track("a", 0), track("blocked", 0), track("silent", 0)], take);
    await vi.runAllTimersAsync();
    await done;
    expect(take).toHaveBeenCalledExactlyOnceWith(new Map([["a", 180], ["blocked", 240], ["silent", 240]]));
  });
});
