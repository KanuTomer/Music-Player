# Sidetape

Six playlists on one cassette player. Pick a tape and it goes into the player; the wave behind it follows the music.

    npm install
    npm run dev

- **Songs:** see [import/README.md](import/README.md). The list ships with the site in `src/data/songs.json`.
- **Look:** one player and one maker's range of cassettes. Names, plastics, light and wave motion are in `src/data/tapes.ts`; the cassette itself, drawn to real measurements, is in `src/cassette/Cassette.tsx`.
- **Sound** comes from YouTube, which the page can't hear. The wave and the level meter follow measurements made beforehand (`npm run import-levels`), or the song's tempo where there are none.
- **Sides:** a side holds 30 minutes of songs, skipped ones included. Then the tape turns over; about one time in ten it tumbles.
- **Checks:** `npm test` and `npm run build`.
