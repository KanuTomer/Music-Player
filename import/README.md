# Playlists

    npm run fetch-playlists
    npm run import-songs

- The first command reads the six public Spotify playlists into CSV files here. Spotify's page shows
  at most 100 songs per playlist and no tempos.
- For a complete list, export the playlist yourself (for example with Exportify) and save it here
  under the same name, such as `rock.csv`. Your own export is never replaced.
- The second command finds each song on YouTube Music, one at a time, and rewrites
  `src/data/songs.json`. If YouTube refuses, wait a few hours and run it again: it carries on.
- `review.csv` lists doubtful matches. To correct one, add its `id` and the right YouTube video ID
  to `scripts/overrides.json`, then run the second command again.
- Everything here except this file stays on your computer.
