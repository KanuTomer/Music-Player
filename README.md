# Sidetape

A personal music player made of six cassettes, one for each of my playlists. Put a tape in and it runs off one reel, round the page with the coming songs hanging from it, past the playback head, where it turns into light that moves with the music, and back onto the other reel. The cassette is clear plastic, so you can see all of that happen.

**[sidetape.vercel.app](https://sidetape.vercel.app)**

## Playing

- **Tapes:** Shoegaze, Punk, Alt/Indie Rock, Rock, Study/Vibe and Road Trip, 475 songs between them. Each has its own colour and its own kind of wave.
- **Sides:** a side holds about 30 minutes, counting songs you skip. Then the cassette turns over by itself. About one time in ten it tumbles through the air instead.
- **Order:** always shuffled. A tape plays every song once before any comes round again, also when you change tapes in between. The page remembers the tape, the side and your place in the song.
- **Keys:** space plays and pauses, the left and right arrows move five seconds.
- **Phones:** the page has a layout of its own, upright or sideways. Held upright, the wave runs down the whole screen, and only the next few songs are shown.

There are no accounts, no database and no server: it's a static page. The sound comes from YouTube, so it needs a connection. On a computer the next song is fetched while one plays, so it starts without a wait.

## Running it

    npm install
    npm run dev

`npm test` runs the tests and `npm run build` makes the finished site in `dist/`.

## How the wave follows the music

A page can't listen to YouTube's sound, so what the wave needs is worked out beforehand and ships with the site. Each song uses the best there is for it:

1. **Its real loudness**, in seven bands, measured from a music file: `npm run import-levels -- "C:/path/to/Music"`. Only the measurements are saved, never the music.
2. **Its real beats**, from MusicBrainz and AcousticBrainz: `npm run import-beats`.
3. **Its tempo**, where there is nothing else.

## Changing the songs

See [import/README.md](import/README.md). The finished list is `src/data/songs.json`.

## Where things are

| | |
|---|---|
| `src/data/tapes.ts` | Names, colours and wave motion of the tapes |
| `src/App.tsx`, `src/styles.css` | The page |
| `src/layout.ts`, `src/way.ts` | Where everything lies on every size of screen, and the way the tape runs |
| `src/Queue.tsx`, `src/Line.tsx`, `src/Display.tsx` | The song cards, the tape on its way, the dot display |
| `src/Deck.tsx`, `src/cassette/` | The cassette, in layers at their real depth, and how it turns |
| `src/frames.ts` | The one clock everything that moves shares, to spare the graphics chip |
| `src/wave/` | The wave and its light, in WebGL |
| `src/player/` | Playing, shuffling, sides and tape sounds |
| `scripts/` | Everything that prepares songs, levels and beats |

Built with React, TypeScript and Vite.
