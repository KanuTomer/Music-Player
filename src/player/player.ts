import { useSyncExternalStore } from "react";
import { TAPES, tapeById, type Song, type Tape, type TapeId } from "../data/tapes";
import { Clock } from "./clock";
import { advance, afterFailure, goBack, makeQueue, restoreQueue, sideOf, type Queue } from "./queue";
import { playSound } from "./sounds";
import { createYouTube, type YouTubePlayer } from "./youtube";

export type Side = "A" | "B";

export type PlayerState = {
  tape: Tape;
  song: Song | undefined;
  list: Song[]; // the songs on this side, in the order they play
  playing: boolean; // what the listener asked for
  loading: boolean; // asked for, but no sound yet
  changing: boolean; // the tape is out of the deck, or being turned over
  arriving: Tape | null; // the tape on its way in, while tapes change
  coming: { side: Side; song: Song | undefined } | null; // what is on the other side, while it turns
  side: Side;
  used: number; // seconds of songs that have gone by on this side, played or skipped
  seconds: number;
  duration: number;
  volume: number;
  notice: string;
};

type Saved = Partial<{
  tape: TapeId;
  song: string;
  seconds: number;
  volume: number;
  side: Side;
  used: number;
  queue: Queue;
}>;

const KEY = "sidetape";
/** Changing tapes, in milliseconds. The page moves the cassettes to these times. */
export const SWAP = {
  open: 320, // the door swings up first
  home: 640, // the old tape goes back to its case
  leave: 560, // when the new one starts out, counted from the open door
  travel: 980,
};
export const SWAP_MS = SWAP.open + SWAP.leave + SWAP.travel;
export const FLIP_MS = 1700;
/** When the turned cassette lands, as a share of the turn. Matches the animation in styles.css. */
const LANDING = 0.84;
/** One side of the tape holds half an hour. */
export const SIDE_SECONDS = 30 * 60;

function readSaved(): Saved {
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? "{}") as Saved | null) ?? {};
  } catch {
    return {};
  }
}

class Player {
  private listeners = new Set<() => void>();
  private youtube: YouTubePlayer | undefined;
  private queue: Queue;
  private onBackup = false;
  private failures = 0;
  private clock = new Clock();
  private savedAt = 0;
  private pausedAt = 0;
  private cued = false; // YouTube has the paused song ready
  private heard = false; // the current song has already played
  private waitingSince = 0;
  private reloaded = false;
  private started = false;
  private wanted: TapeId | undefined; // chosen while the player was busy with a tape
  state: PlayerState;

  constructor() {
    const saved = readSaved();
    const tape = tapeById(saved.tape);
    const known = tape.songs.findIndex((song) => song.id === saved.song);
    this.queue = restoreQueue(saved.queue, tape.songs.length, known) ?? makeQueue(tape.songs.length, known >= 0 ? known : undefined);
    const song = tape.songs[this.queue.order[this.queue.at]!];
    const volume = Number(saved.volume ?? 80);
    const used = Math.max(0, Number(saved.used) || 0);
    this.state = {
      tape,
      song,
      list: this.listFor(tape, this.queue, used),
      playing: false,
      loading: false,
      changing: false,
      arriving: null,
      coming: null,
      side: saved.side === "B" ? "B" : "A",
      used,
      seconds: known >= 0 ? Number(saved.seconds) || 0 : 0,
      duration: song?.seconds ?? 0,
      volume: Number.isFinite(volume) ? Math.min(100, Math.max(0, volume)) : 80,
      notice: "",
    };
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  snapshot = () => this.state;

  private set(change: Partial<PlayerState>) {
    this.state = { ...this.state, ...change };
    for (const listener of this.listeners) listener();
  }

  private save() {
    const { tape, song, seconds, volume, side, used } = this.state;
    this.savedAt = Date.now();
    try {
      localStorage.setItem(KEY, JSON.stringify({ tape: tape.id, song: song?.id, seconds, volume, side, used, queue: this.queue }));
    } catch {
      // Private windows can refuse storage. Playing still works.
    }
  }

  start(host: HTMLElement) {
    if (this.started) return;
    this.started = true;
    window.addEventListener("pagehide", () => this.save());
    window.setInterval(() => this.tick(), 250);
    createYouTube(host, {
      onReady: () => undefined,
      onState: (state) => {
        if (state === "cued") {
          this.cued = true;
          if (this.state.playing && !this.state.changing) this.youtube?.playVideo();
        } else if (state === "ended") this.next();
        else if (state === "playing") {
          this.failures = 0;
          this.heard = true;
          if (this.state.playing) this.set({ loading: false, notice: "" });
          else if (this.state.changing || Date.now() - this.pausedAt < 1500) this.youtube?.pauseVideo();
          else this.set({ playing: true, loading: false, notice: "" }); // resumed with a media key
        } else if (state === "buffering" && this.state.playing) this.set({ loading: true });
        else if (state === "paused") window.setTimeout(() => this.pausedElsewhere(), 400);
      },
      onError: () => this.failed(),
      onBlocked: () => this.set({ playing: false, loading: false, notice: "Press play to start the sound." }),
    }).then(
      (youtube) => {
        this.youtube = youtube;
        youtube.setVolume(this.state.volume);
        this.load(this.state.seconds);
      },
      () => this.set({ playing: false, loading: false, notice: "YouTube didn't load. Check your connection or ad blocker, then reload." }),
    );
  }

  /** Media keys and headsets pause YouTube directly, so the page has to follow. */
  private pausedElsewhere() {
    const { playing, loading, changing } = this.state;
    if (playing && !loading && !changing && this.youtube?.getPlayerState() === 2) this.set({ seconds: this.position(), playing: false });
  }

  /** Playback position right now, for anything that draws every frame. */
  position = () => {
    const now = performance.now();
    const { playing, loading, changing, seconds } = this.state;
    if (!playing || loading || changing || !this.youtube) return this.clock.set(seconds, now);
    return this.clock.read(this.youtube.getCurrentTime() || 0, now);
  };

  /** Where the tape itself is: what has gone by on this side, and this song so far. */
  tapePosition = () => this.state.used + this.position();

  private tick() {
    this.checkStalled();
    if (!this.youtube || !this.state.playing || this.state.loading || this.state.changing) return;
    const seconds = this.youtube.getCurrentTime() || 0;
    const duration = this.youtube.getDuration() || this.state.duration;
    this.set({ seconds, duration });
    if (Date.now() - this.savedAt > 5000) this.save();
  }

  /** A load that YouTube has dropped is asked for once more, and after that the listener is told. */
  private checkStalled() {
    const { playing, loading, changing, seconds } = this.state;
    if (!this.youtube || !playing || !loading || changing) {
      this.waitingSince = 0;
      this.reloaded = false;
      return;
    }
    this.waitingSince ||= Date.now();
    if (Date.now() - this.waitingSince < (this.reloaded ? 8000 : 5000)) return;
    this.waitingSince = Date.now();
    if (this.reloaded) this.set({ notice: "YouTube is taking a long time. Try Next, or check your connection." });
    this.reloaded = true;
    this.load(seconds);
  }

  private load(seconds = 0) {
    const { song, playing } = this.state;
    if (!song || !this.youtube) return;
    const options = { videoId: (this.onBackup && song.backup) || song.video, startSeconds: seconds };
    this.cued = this.heard = false;
    if (playing) this.youtube.loadVideoById(options);
    else this.youtube.cueVideoById(options);
  }

  private songAt(queue: Queue) {
    return this.state.tape.songs[queue.order[queue.at]!];
  }

  private listFor(tape: Tape, queue: Queue, used: number) {
    const seconds = tape.songs.map((song) => song.seconds);
    return sideOf(queue, seconds, used, SIDE_SECONDS).map((index) => tape.songs[index]!);
  }

  private show(queue: Queue) {
    this.queue = queue;
    this.onBackup = false;
    const song = this.songAt(queue);
    this.set({ song, list: this.listFor(this.state.tape, queue, this.state.used), seconds: 0, duration: song?.seconds ?? 0, loading: this.state.playing });
    this.save();
    this.load();
  }

  private failed() {
    if (this.state.changing) return;
    const { song, playing } = this.state;
    if (this.onBackup || !song?.backup) this.failures += 1;
    const action = afterFailure(Boolean(song?.backup), this.onBackup, this.failures);
    if (action === "backup") {
      this.onBackup = true;
      this.load(this.state.seconds);
    } else if (action === "stop") {
      this.failures = 0;
      this.set({ playing: false, loading: false, notice: "YouTube refused several songs in a row. Try another tape, or try again later." });
    } else {
      this.set({ notice: playing ? `Skipped ${song?.title ?? "a song"}: YouTube won't play it here.` : "" });
      this.show(advance(this.queue));
    }
  }

  toggle = () => {
    if (!this.state.song) return;
    if (this.state.playing) {
      this.pausedAt = Date.now();
      this.set({ seconds: this.position(), playing: false, loading: false });
      this.youtube?.pauseVideo();
      this.save();
    } else {
      this.set({ playing: true, loading: true, notice: "" });
      if (this.state.changing) return;
      this.youtube?.unMute();
      // YouTube ignores this while it is still preparing the song, so then it waits for "cued".
      if (this.cued || this.heard) this.youtube?.playVideo();
    }
  };

  /** The song that is leaving counts in full, whether it was heard or skipped. */
  next = () => {
    if (this.state.changing) return;
    const queue = advance(this.queue);
    const used = this.state.used + (this.state.song?.seconds ?? 0);
    if (used >= SIDE_SECONDS) return this.turnOver(queue);
    this.set({ used });
    this.show(queue);
  };

  /** Takes the tape out, turns it over and starts the next song on the other side. */
  private turnOver(queue: Queue) {
    const side = this.state.side === "A" ? "B" : "A";
    this.youtube?.pauseVideo();
    playSound("tape", this.state.volume);
    this.set({ changing: true, coming: { side, song: this.songAt(queue) }, notice: "" });
    window.setTimeout(() => {
      playSound("tape", this.state.volume);
      window.setTimeout(() => {
        this.set({ side, used: 0, changing: false, coming: null });
        this.show(queue);
        this.changeToWanted();
      }, FLIP_MS * (1 - LANDING));
    }, FLIP_MS * LANDING);
  }

  /** Back to the start of the song, or to the one before if it has only just begun. */
  previous = () => {
    if (this.state.changing) return;
    playSound("rewind", this.state.volume);
    if (this.state.seconds > 3 || this.queue.at === 0) this.seek(0);
    else {
      const queue = goBack(this.queue);
      const back = this.songAt(queue)?.seconds ?? 0;
      this.set({ used: Math.max(0, this.state.used - back) });
      this.show(queue);
    }
  };

  seek = (seconds: number) => {
    const to = Math.min(Math.max(0, seconds), Math.max(0, this.state.duration - 1));
    this.set({ seconds: to });
    if (this.state.playing) this.youtube?.seekTo(to, true);
    else this.load(to); // seeking a video that isn't playing would start it
    this.save();
  };

  /** Changes tapes. One chosen while another is still moving goes in next. */
  insert = (id: TapeId) => {
    const { changing, volume } = this.state;
    if (changing) {
      this.wanted = id;
      return;
    }
    const tape = tapeById(id);
    if (tape.id === this.state.tape.id) return;
    this.youtube?.pauseVideo();
    playSound("tape", volume);
    this.set({ seconds: this.position(), changing: true, arriving: tape, notice: "" });
    const landing = SWAP_MS - SWAP.travel * 0.1;
    window.setTimeout(() => {
      playSound("tape", this.state.volume);
      window.setTimeout(() => {
        this.failures = 0;
        this.set({ tape, changing: false, arriving: null, side: "A", used: 0 });
        this.show(makeQueue(tape.songs.length));
        this.changeToWanted();
      }, SWAP_MS - landing);
    }, landing);
  };

  private changeToWanted() {
    const id = this.wanted;
    this.wanted = undefined;
    if (id) this.insert(id);
  }

  setVolume = (volume: number) => {
    this.set({ volume });
    this.youtube?.setVolume(volume);
    this.save();
  };
}

export const player = new Player();
export const usePlayer = () => useSyncExternalStore(player.subscribe, player.snapshot, player.snapshot);
export { TAPES };
