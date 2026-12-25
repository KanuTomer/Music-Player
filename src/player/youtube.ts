// The part of YouTube's IFrame API this player uses.
export type Deck = {
  loadVideoById(options: { videoId: string; startSeconds?: number }): void;
  cueVideoById(options: { videoId: string; startSeconds?: number }): void;
  cuePlaylist(options: { listType: "playlist"; list: string }): void;
  getPlaylist(): string[] | null;
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  setVolume(volume: number): void;
  mute(): void;
  unMute(): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
};

export type YouTubePlayer = Omit<Deck, "mute" | "cuePlaylist" | "getPlaylist"> & {
  /** Fetches a song in the background, so that loading it later starts it at once. */
  prepare(videoId: string): void;
};

type YouTubeApi = {
  Player: new (
    element: HTMLElement,
    options: {
      width: number;
      height: number;
      playerVars: Record<string, string | number>;
      events: Record<string, (event: { data: number }) => void>;
    },
  ) => Deck;
};

declare global {
  interface Window {
    YT?: YouTubeApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

type YouTubeEvents = {
  onState(state: "playing" | "paused" | "ended" | "buffering" | "cued"): void;
  onError(): void;
  onBlocked(): void;
};

const STATES: Record<number, Parameters<YouTubeEvents["onState"]>[0]> = {
  0: "ended",
  1: "playing",
  2: "paused",
  3: "buffering",
  5: "cued",
};

let loading: Promise<YouTubeApi> | undefined;

/** Asked for once, however many players there will be. */
export function loadApi(): Promise<YouTubeApi> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  return (loading ??= new Promise((resolve, reject) => {
    window.onYouTubeIframeAPIReady = () => resolve(window.YT!);
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = () => reject(new Error("YouTube did not load"));
    document.head.append(script);
  }));
}

const CHECK_MS = 2500; // a prepared song should be playing by then

/**
 * Two hidden players. One plays; the other starts the next song without sound and holds it, and
 * when its turn comes they change places. YouTube has no other way to fetch a song ahead of time.
 */
export async function createYouTube(host: HTMLElement, events: YouTubeEvents): Promise<YouTubePlayer> {
  const api = await loadApi();
  let playing: Deck;
  let spare: Deck | undefined;
  let holds = ""; // the song in the spare player
  let coming = false; // the spare player has been asked for
  let held = false; // it has started, so its beginning is here
  let refused = ""; // one that won't play, which the page finds out when it gets there
  let check = 0;
  // Phones only let a player make sound once it has been touched, so there one does everything.
  let ahead = window.matchMedia?.("(pointer: fine)").matches ?? false;

  const open = (onReady: (deck: Deck) => void) => {
    // YouTube replaces the element it is given, so it gets one React doesn't own.
    const target = document.createElement("div");
    host.append(target);
    const deck: Deck = new api.Player(target, {
      width: 200,
      height: 200,
      playerVars: { controls: 0, disablekb: 1, playsinline: 1, rel: 0, origin: window.location.origin },
      events: {
        onReady: () => onReady(deck),
        onStateChange: ({ data }) => {
          const state = STATES[data];
          if (deck === playing) {
            if (state) events.onState(state);
          } else if (state === "playing") {
            deck.pauseVideo();
            // Only if it got away: going back costs a moment when it has to start.
            if (holds && !held && deck.getCurrentTime() > 0.4) deck.seekTo(0, true);
            held = Boolean(holds);
          }
        },
        onError: () => {
          if (deck === playing) events.onError();
          else [refused, holds] = [holds, ""];
        },
        onAutoplayBlocked: () => {
          if (deck === playing) events.onBlocked();
        },
      },
    });
  };

  playing = await new Promise<Deck>((resolve) => open(resolve));

  const fetchInto = (deck: Deck, videoId: string) => {
    deck.mute();
    deck.loadVideoById({ videoId });
  };
  const change = () => {
    [playing, spare] = [spare!, playing];
    holds = "";
    held = false;
    spare.pauseVideo();
  };

  return {
    prepare(videoId) {
      if (!ahead || videoId === holds || videoId === refused) return;
      holds = videoId;
      held = false;
      if (spare) return fetchInto(spare, videoId);
      if (coming) return;
      coming = true;
      open((deck) => {
        spare = deck;
        if (holds) fetchInto(deck, holds);
      });
    },
    loadVideoById(options) {
      window.clearTimeout(check);
      if (!spare || !held || holds !== options.videoId || options.startSeconds) return playing.loadVideoById(options);
      change();
      playing.unMute();
      playing.setVolume(100);
      playing.playVideo();
      check = window.setTimeout(() => {
        const state = playing.getPlayerState();
        if (state === 1 || state === 3) return;
        // The browser wouldn't have it. Back to the player that was allowed to make sound.
        ahead = false;
        change();
        playing.loadVideoById(options);
      }, CHECK_MS);
    },
    cueVideoById(options) {
      window.clearTimeout(check);
      playing.cueVideoById(options);
    },
    pauseVideo() {
      window.clearTimeout(check);
      playing.pauseVideo();
    },
    playVideo: () => playing.playVideo(),
    seekTo: (seconds, allowSeekAhead) => playing.seekTo(seconds, allowSeekAhead),
    setVolume: (volume) => playing.setVolume(volume),
    unMute: () => playing.unMute(),
    getCurrentTime: () => playing.getCurrentTime(),
    getDuration: () => playing.getDuration(),
    getPlayerState: () => playing.getPlayerState(),
  };
}
