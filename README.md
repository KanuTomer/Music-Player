# Sidetape

Six playlists on six cassettes. The tape leaves the cassette, runs round the page with the songs still to come hanging from it, passes the playback head and turns into light.

    npm install
    npm run dev

- **Songs:** see [import/README.md](import/README.md). The list ships with the site in `src/data/songs.json`.
- **Look:** one page for every tape (`src/App.tsx`, `src/styles.css`), laid out in `src/layout.ts` with a route of its own for phones. It takes the one colour of the tape that's in. Names, plastics, colours and wave motion are in `src/data/tapes.ts`; the cassette, drawn to real measurements, is in `src/cassette/Cassette.tsx`. The wave lights the dark around it (`src/wave/`).
- **Sound** comes from YouTube, which the page can't hear. The wave and the level meter follow measurements made beforehand (`npm run import-levels`), or the song's tempo where there are none.
- **Sides:** a side holds 30 minutes of songs, skipped ones included. Then the tape turns over; about one time in ten it tumbles.
- **Checks:** `npm test` and `npm run build`.
