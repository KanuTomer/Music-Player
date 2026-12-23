// Pure helpers for the beat importer, kept apart so they can be tested.
import { scoreMatch } from "./lib.mjs";

/** The recordings that are this song in this version, best first. */
export function rankRecordings(song, recordings) {
  return recordings
    .map((recording) => {
      const seconds = (recording.length ?? 0) / 1000;
      const artist = (recording["artist-credit"] ?? []).map((credit) => credit.name).join(", ");
      const title = [recording.title, recording.disambiguation && `(${recording.disambiguation})`].filter(Boolean).join(" ");
      return { id: recording.id, gap: Math.abs(seconds - song.seconds), score: scoreMatch(song, { title, artist, seconds }) };
    })
    .filter(({ gap, score }) => gap <= 5 && score >= 0.75)
    .sort((a, b) => b.score - a.score || a.gap - b.gap);
}

/** The analysed file closest in length to the song, or null if none is close enough. */
export function pickAnalysis(song, answer) {
  let best = null;
  for (const [id, versions] of Object.entries(answer)) {
    const data = versions?.["0"];
    const beats = data?.rhythm?.beats_position;
    const seconds = data?.metadata?.audio_properties?.length;
    if (!Array.isArray(beats) || beats.length < 16 || !seconds) continue;
    const gap = Math.abs(seconds - song.seconds);
    if (gap > 4 || (best && best.gap <= gap)) continue;
    best = { id, gap: Number(gap.toFixed(2)), bpm: Number(data.rhythm.bpm.toFixed(2)), beats: beats.map((beat) => Math.round(beat * 1000)), bands: data.rhythm.beats_loudness_band_ratio?.mean?.map((value) => Number(value.toFixed(3))) ?? null };
  }
  return best;
}

/** Beats as the first time and then the gaps between them, in milliseconds. */
export function packBeats({ beats, bands }) {
  return { gaps: beats.map((beat, index) => beat - (index ? beats[index - 1] : 0)), bands };
}
