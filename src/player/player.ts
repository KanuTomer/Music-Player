import { useSyncExternalStore } from "react";
import { TAPES, tapeById, type Song, type Tape, type TapeId } from "../data/tapes";
import { Clock } from "./clock";
import { advance, afterFailure, goBack, makeQueue, type Queue } from "./queue";
import { playSound } from "./sounds";
import { createYouTube, type YouTubePlayer } from "./youtube";

export type PlayerState = {
  tape: Tape;
  song: Song | undefined;
  playing: boolean; // what the listener asked for
  loading: boolean; // asked for, but no sound yet
  changing: boolean; // the tape is out of the deck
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
}>;

const KEY = "sidetape";
export const EJECT_MS = 520;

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
  private timer = 0;
  private started = false;
  private pendingTape: Tape | undefined;
  state: PlayerState;

  constructor() {
    const saved = readSaved();
    const tape = tapeById(saved.tape);
    const known = tape.songs.findIndex((song) => song.id === saved.song);
    this.queue = makeQueue(tape.songs.length, known >= 0 ? known : undefined);
    const song = tape.songs[this.queue.order[this.queue.at]!];
    const volume = Number(saved.volume ?? 80);
    this.state = {
      tape,
      song,
      playing: false,
      loading: false,
      changing: false,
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
    const { tape, song, seconds, volume } = this.state;
    this.savedAt = Date.now();
    try {
      localStorage.setItem(KEY, JSON.stringify({ tape: tape.id, song: song?.id, seconds, volume }));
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
        if (state === "ended") this.next();
        else if (state === "playing") {
          this.failures = 0;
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

  private tick() {
    if (!this.youtube || !this.state.playing || this.state.loading || this.state.changing) return;
    const seconds = this.youtube.getCurrentTime() || 0;
    const duration = this.youtube.getDuration() || this.state.duration;
    this.set({ seconds, duration });
    if (Date.now() - this.savedAt > 5000) this.save();
  }

  private load(seconds = 0) {
    const { song, playing } = this.state;
    if (!song || !this.youtube) return;
    const options = { videoId: (this.onBackup && song.backup) || song.video, startSeconds: seconds };
    if (playing) this.youtube.loadVideoById(options);
    else this.youtube.cueVideoById(options);
  }

  private show(queue: Queue) {
    this.queue = queue;
    this.onBackup = false;
    const song = this.state.tape.songs[queue.order[queue.at]!];
    this.set({ song, seconds: 0, duration: song?.seconds ?? 0, loading: this.state.playing });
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
      this.youtube?.playVideo();
    }
  };

  next = () => {
    if (!this.state.changing) this.show(advance(this.queue));
  };

  /** Back to the start of the song, or to the one before if it has only just begun. */
  previous = () => {
    if (this.state.changing) return;
    playSound("rewind", this.state.volume);
    if (this.state.seconds > 3 || this.queue.at === 0) this.seek(0);
    else this.show(goBack(this.queue));
  };

  seek = (seconds: number) => {
    const to = Math.min(Math.max(0, seconds), Math.max(0, this.state.duration - 1));
    this.set({ seconds: to });
    if (this.state.playing) this.youtube?.seekTo(to, true);
    else this.load(to); // seeking a video that isn't playing would start it
    this.save();
  };

  insert = (id: TapeId) => {
    const tape = tapeById(id);
    if (tape.id === (this.pendingTape ?? this.state.tape).id) return;
    this.pendingTape = tape;
    this.youtube?.pauseVideo();
    playSound("tape", this.state.volume);
    this.set({ changing: true, notice: "" });
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      this.pendingTape = undefined;
      this.failures = 0;
      this.set({ tape, changing: false });
      this.show(makeQueue(tape.songs.length));
    }, EJECT_MS);
  };

  setVolume = (volume: number) => {
    this.set({ volume });
    this.youtube?.setVolume(volume);
    this.save();
  };
}

export const player = new Player();
export const usePlayer = () => useSyncExternalStore(player.subscribe, player.snapshot, player.snapshot);
export { TAPES };
