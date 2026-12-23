# Sidetape

Six playlists on one cassette player. The tape runs out of the cassette and becomes the light.

    npm install
    npm run dev

- **Songs:** see [import/README.md](import/README.md). The list ships with the site in `src/data/songs.json`.
- **Look:** one player and one maker's range of cassettes. Names, plastics, light and wave motion are in `src/data/tapes.ts`; the cassette itself, drawn to real measurements, is in `src/cassette/Cassette.tsx`.
- **Sound** comes from YouTube. The page can't hear it, so the wave follows each song's tempo. **Listen live** (Chrome or Edge on a computer) shares the tab's sound with the wave, which then follows the music itself.
- **Checks:** `npm test` and `npm run build`.
