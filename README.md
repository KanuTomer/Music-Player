# Sidetape

A music player made of cassettes: six for my own playlists, and room for yours. Put a tape in and it runs off one reel, round the page with the coming songs hanging from it, past the playback head, where it turns into light that moves with the music, and back onto the other reel. The cassette is clear plastic, so you can see all of that happen.

**[sidetape.vercel.app](https://sidetape.vercel.app)**

## Playing

- **Tapes:** Shoegaze, Punk, Alt/Indie Rock, Rock, Study/Vibe and Road Trip, 475 songs between them. Each has its own colour and its own kind of wave.
- **Sides:** a side holds about 30 minutes, counting songs you skip. Then the cassette turns over by itself. About one time in ten it tumbles through the air instead.
- **Order:** always shuffled. A tape plays every song once before any comes round again, also when you change tapes in between. The page remembers the tape, the side and your place in the song.
- **Your own tapes:** press **Add a tape** and paste a link to a public or unlisted YouTube playlist, album or mix. The tape goes in and plays, and two questions about the music pick its wave and colour. **Change** gives it another name or look, removes it, or copies a link that opens the same tape for somebody else. There's room for eight, with the first 200 songs of each.
- **Removing tapes:** any of the six can go too. They wait under **Add a tape** in case you want them back.
- **What's remembered:** your tapes, the one that's in and your place in the song, in this browser only.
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

Tapes you add have only a usual tempo to go by, except for songs that are also on one of the six.

## Changing the songs

See [import/README.md](import/README.md). The finished list is `src/data/songs.json`.

## Where things are

| | |
|---|---|
| `src/data/tapes.ts` | Names, colours and wave motion of the tapes |
| `src/data/added.ts` | Tapes made from YouTube playlists: how they look, are kept and are shared |
| `src/App.tsx`, `src/styles.css` | The page |
| `src/Adding.tsx` | Adding and changing a tape |
| `src/layout.ts`, `src/way.ts` | Where everything lies on every size of screen, and the way the tape runs |
| `src/Queue.tsx`, `src/Line.tsx`, `src/Display.tsx` | The song cards, the tape on its way, the dot display |
| `src/Deck.tsx`, `src/cassette/` | The cassette, in layers at their real depth, and how it turns |
| `src/frames.ts` | The one clock everything that moves shares, to spare the graphics chip |
| `src/wave/` | The wave and its light, in WebGL |
| `src/player/` | Playing, shuffling, sides and tape sounds, and reading YouTube playlists |
| `scripts/` | Everything that prepares songs, levels and beats |

Built with React, TypeScript and Vite.
