// The part of YouTube's IFrame API this player uses.
type YouTubePlayer = {
  loadVideoById(options: { videoId: string; startSeconds?: number }): void;
  cueVideoById(options: { videoId: string; startSeconds?: number }): void;
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  setVolume(volume: number): void;
  unMute(): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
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
  ) => YouTubePlayer;
};

declare global {
  interface Window {
    YT?: YouTubeApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

export type YouTubeEvents = {
  onReady(): void;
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

function loadApi(): Promise<YouTubeApi> {
  return new Promise((resolve, reject) => {
    if (window.YT?.Player) return resolve(window.YT);
    window.onYouTubeIframeAPIReady = () => resolve(window.YT!);
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = () => reject(new Error("YouTube did not load"));
    document.head.append(script);
  });
}

export async function createYouTube(host: HTMLElement, events: YouTubeEvents): Promise<YouTubePlayer> {
  const api = await loadApi();
  // YouTube replaces the element it is given, so it gets one React doesn't own.
  const target = document.createElement("div");
  host.replaceChildren(target);
  return new Promise((resolve) => {
    const player = new api.Player(target, {
      width: 200,
      height: 200,
      playerVars: { controls: 0, disablekb: 1, playsinline: 1, rel: 0, origin: window.location.origin },
      events: {
        onReady: () => {
          resolve(player);
          events.onReady();
        },
        onStateChange: ({ data }) => {
          const state = STATES[data];
          if (state) events.onState(state);
        },
        onError: () => events.onError(),
        onAutoplayBlocked: () => events.onBlocked(),
      },
    });
  });
}

export type { YouTubePlayer };
