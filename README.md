<div align="center">

# Sidetape

**A music player made of cassettes.**
Put in a tape and watch it turn into light.

### [Play it at sidetape.vercel.app](https://sidetape.vercel.app)

<img src="docs/study.webp" alt="Sidetape on a computer: a clear violet cassette, its tape running round the page with the coming songs hanging from it, and a wave of light" width="100%">

</div>

There are no album covers here and no list to scroll. There's a cassette. Its tape leaves one reel, runs round your screen with the coming songs hanging from it, and passes a playback head that turns it into a wave of light. Then it winds back onto the other reel. The shell is clear plastic, so you see all of it happen.

## Every tape has its own light

Six tapes are in the box, with 475 songs between them: Shoegaze, Punk, Alt/Indie Rock, Rock, Study/Vibe and Road Trip. Each has a colour and a wave of its own. Punk comes out in sharp splinters, Shoegaze in a slow curtain, and Road Trip rolls by like hills.

| Punk | Road Trip | Shoegaze |
|:---:|:---:|:---:|
| <img src="docs/punk.webp" alt="The Punk tape, with sharp green splinters of light"> | <img src="docs/road-trip.webp" alt="The Road Trip tape, with rolling orange hills of light"> | <img src="docs/shoegaze.webp" alt="The Shoegaze tape, with a slow pink curtain of light"> |

## Put your own playlist on a tape

<img src="docs/your-tape.webp" alt="A YouTube playlist that has become a green cassette, with two questions about the music under the controls" width="100%">

1. Press **Add a tape** and paste a link to a YouTube or YouTube Music playlist.
2. It goes in and starts to play, with its name written on the label.
3. Say how loud it is, and whether it feels like night or day. That picks its wave and its colour.

You can rename it, change its look, or **copy a link** that puts the same tape in somebody else's player. There's no account to make: your tapes are kept in your own browser. Don't care for one of the six? Take it out, and put it back whenever you like.

## In your pocket

Held upright, the wave runs down the whole screen. Turn the phone on its side and the page rearranges itself.

<p align="center">
  <img src="docs/phone-alt.webp" alt="The Alt/Indie Rock tape on a phone, in blue" width="31%">
  <img src="docs/phone-road-trip.webp" alt="The Road Trip tape on a phone, in orange" width="31%">
  <img src="docs/phone-shoegaze.webp" alt="The Shoegaze tape on a phone, in pink" width="31%">
</p>

## The small things

- **It has two sides.** After about half an hour the cassette lifts out, turns over and carries on. Once in a while it tumbles through the air instead.
- **The reels are honest.** One empties as the other fills, as far as the side has played.
- **No repeats.** Always shuffled, but a tape plays every song before any comes round again, even if you change tapes in between.
- **It keeps your place.** Come back tomorrow, and the same tape is in at the same moment of the same song.
- **Any language.** Titles light up on the dot display in whatever script they're written in.
- **From the keyboard.** Space plays and pauses, and the left and right arrows move five seconds.

## Good to know

- The sound comes from YouTube, so you need a connection. Songs that YouTube doesn't allow on other sites are skipped.
- Your playlist has to be public or unlisted. There's room for eight tapes of your own, with the first 200 songs of each.
- On the six tapes, the wave follows each song's measured loudness or beats where they're known, and its tempo where they aren't. On your own tapes it keeps a steady beat that suits how loud you said the music is.

---

<details>
<summary><b>For developers</b></summary>

### Running it

    npm install
    npm run dev

`npm test` runs the tests, and `npm run build` makes the finished site in `dist/`. It's a static page built with React, TypeScript, Vite and WebGL, without a server or a database.

### How the wave follows the music

A page can't listen to YouTube's sound, so what the wave needs is worked out beforehand and ships with the site. Each song uses the best there is for it:

1. **Its loudness**, in seven bands, measured from a music file: `npm run import-levels -- "C:/path/to/Music"`. Only the measurements are saved, never the music.
2. **Its beats**, from MusicBrainz and AcousticBrainz: `npm run import-beats`.
3. **Its tempo**, where there is nothing else.

### Changing the songs

See [import/README.md](import/README.md). The finished list is `src/data/songs.json`.

### Where things are

| | |
|---|---|
| `src/data/` | The six tapes, their songs, and the tapes visitors add |
| `src/App.tsx`, `src/styles.css`, `src/layout.ts` | The page, and where everything lies on every size of screen |
| `src/Adding.tsx` | Adding and changing a tape |
| `src/Deck.tsx`, `src/cassette/` | The cassette and how it turns |
| `src/Queue.tsx`, `src/Line.tsx`, `src/way.ts`, `src/Display.tsx` | The song cards, the tape on its way and the dot display |
| `src/wave/`, `src/frames.ts` | The wave, and the one clock everything that moves shares |
| `src/player/` | Playing, shuffling, sides, tape sounds and reading YouTube playlists |
| `scripts/` | Everything that prepares songs, loudness and beats |

</details>
