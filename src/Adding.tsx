// Making a tape from a YouTube playlist, and changing it later. It all happens in the place of the
// tapes' names: first the link, and then, with the tape already playing, what the music is like. The
// page itself shows what each answer does.
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { COLOURS, NAME_LENGTH, addedById, allTapes, firstColour, fromLink, idOf, inMood, isFull, labelled, put, putBack, remove, removedTapes, restyle, tapeById, toLink, useTapes, type Look } from "./data/added";
import { SIDE_SECONDS, player } from "./player/player";
import { listIn, measure, readPlaylist } from "./player/playlist";

type Mode = "tapes" | "link" | "tone" | "edit" | "remove"; // the last is for one of the six, which have nothing to change
const HINT = "Any public or unlisted playlist, from YouTube or YouTube Music.";
const FULL = "There's no room for more tapes. Remove one of yours first.";

/** Lengths that aren't known yet are found while the tape is in. */
const finishing = new Set<string>();
async function finish(id: string) {
  const added = addedById(id);
  if (!added || finishing.has(id)) return;
  finishing.add(id);
  await measure(added.songs, (lengths) => {
    const now = addedById(id);
    if (now) put({ ...now, songs: now.songs.map((song) => ({ ...song, seconds: song.seconds || lengths.get(song.video) || 0 })) });
    return Boolean(now);
  });
  finishing.delete(id);
}

/** `id` is the tape that's in. */
export function useAdding(id: string) {
  const [mode, setMode] = useState<Mode>("tapes");
  const [target, setTarget] = useState(""); // the tape the questions are about
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [say, setSay] = useState(HINT);
  const reading = useRef<AbortController>(undefined);

  const go = (to: Mode, id = "") => {
    reading.current?.abort();
    setLink("");
    setBusy(false);
    setSay(to === "link" && isFull() && !removedTapes().length ? FULL : HINT);
    setTarget(id);
    setMode(to);
  };

  /** `given` is the look that came with a shared link. */
  // (YouTube lists 200 songs at most.)
  const add = async (text: string, given?: Look) => {
    const list = listIn(text);
    if (!list) return setSay("That isn't a link to a YouTube playlist.");
    const id = idOf(list);
    const known = addedById(id);
    if (!known && isFull()) return setSay(FULL);
    if (!known || !given) {
      const stop = new AbortController();
      reading.current?.abort();
      reading.current = stop;
      setBusy(true);
      setSay("Looking for the playlist");
      try {
        const { name, songs } = await readPlaylist(list, (count) => setSay(`Found ${count === 200 ? "the first " : ""}${count} ${count === 1 ? "song" : "songs"}, getting the tape ready`), stop.signal, SIDE_SECONDS);
        // Asked for again, a playlist brings its new songs and keeps its look.
        const now = addedById(id);
        const look: Look = now ?? given ?? { name: "", loud: 1, mood: "day", colour: firstColour(list, "day") };
        const old = now?.songs.filter((song) => songs.some((each) => each.video === song.video)) ?? [];
        const fresh = songs.filter((song) => !old.some((each) => each.video === song.video));
        put({ name: look.name || labelled(name), loud: look.loud, mood: look.mood, colour: look.colour, list, songs: [...old, ...fresh] });
      } catch (error) {
        if (stop.signal.aborted) return;
        setBusy(false);
        return setSay((error as Error).message);
      }
    }
    player.insert(id, !known);
    // Nobody has touched the page that a link opens, and then the browser allows no sound.
    if (!given && !player.state.playing) player.toggle();
    go(given || known ? "tapes" : "tone", id);
  };

  useEffect(() => {
    const open = () => {
      const shared = fromLink(window.location.hash);
      if (!shared) return;
      history.replaceState(null, "", window.location.pathname + window.location.search);
      const { list, ...look } = shared;
      go("link");
      setLink(list);
      void add(list, look);
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []);

  useEffect(() => void finish(id), [id]);

  return { mode, target, link, busy, say, go, add, setLink };
}

type Adding = ReturnType<typeof useAdding>;
type Props = { adding: Adding; id: string; still: boolean };

/** Right of the playing keys: what can be done with the tapes. `id` is the tape that's in. */
export function Acts({ adding: { mode, target, go }, id, still }: Props) {
  const only = useTapes().length < 2;
  if (mode === "tapes")
    return (
      <div className="acts">
        {still && addedById(id) && <Act name="Change" label="Change this tape" onPress={() => go("edit", id)} />}
        {still && !addedById(id) && !only && <Act name="Remove" label="Remove this tape" onPress={() => go("remove", id)} />}
        <Act name="Add a tape" plus onPress={() => go("link")} />
      </div>
    );
  const away = () => {
    if (player.state.tape.id === target) player.insert(allTapes().find((tape) => tape.id !== target)!.id);
    remove(target);
    go("tapes");
  };
  return (
    <div className="acts">
      {(mode === "remove" || mode === "edit") && !only && <Act name="Remove" label="Remove this tape" onPress={away} />}
      {mode === "edit" && <Share id={target} />}
      <Act name={mode === "link" ? "Cancel" : mode === "remove" ? "Keep" : "Done"} onPress={() => go("tapes")} />
    </div>
  );
}

type ActProps = { name: string; label?: string; plus?: boolean; onPress: () => void };
const Act = ({ name, label, plus, onPress }: ActProps) => (
  <button type="button" aria-label={label} onClick={onPress}>
    {plus && <i aria-hidden="true">+</i>}
    {name}
  </button>
);

function Share({ id }: { id: string }) {
  const [said, setSaid] = useState("");
  const share = async () => {
    const link = `${window.location.origin}${window.location.pathname}#${toLink(addedById(id)!)}`;
    const done = await navigator.clipboard?.writeText(link).then(
      () => true,
      () => false,
    );
    if (!done) window.prompt("Copy this link:", link);
    setSaid(done ? "Copied" : "");
    window.setTimeout(() => setSaid(""), 1800);
  };
  return (
    <button type="button" className="share" aria-live="polite" onClick={share}>
      {said || "Copy link"}
    </button>
  );
}

/** What stands where the tapes' names were. */
export function Panel({ adding }: { adding: Adding }) {
  useTapes();
  const { mode, target } = adding;
  if (mode === "link") return <LinkField {...adding} />;
  if (mode === "remove")
    return (
      <div className="panel">
        <p className="hint" role="status">
          Take {tapeById(target).name} off your page? You can put it back any time, under Add a tape.
        </p>
      </div>
    );
  const look = addedById(target);
  if (!look) return null;
  const set = (part: Partial<Look>) => restyle(target, part);
  return (
    <div className="panel" onKeyDown={(event) => (event.key === "Escape" || (event.key === "Enter" && event.target instanceof HTMLInputElement)) && adding.go("tapes")}>
      {mode === "edit" && (
        <div className="naming">
          <input className="field" aria-label="Name on the label" placeholder="My tape" maxLength={NAME_LENGTH} value={look.name} onChange={(event) => set({ name: event.target.value })} />
          <div className="colours" role="group" aria-label="Colour">
            {COLOURS.map(({ shell }, index) => (
              <button key={index} type="button" aria-label={`Colour ${index + 1}`} aria-pressed={look.colour === index} style={{ "--stripe": shell.stripe } as CSSProperties} onClick={() => set({ colour: index })} />
            ))}
          </div>
        </div>
      )}
      <div className="asks">
        <div role="group" aria-label="How loud is it?">
          <p>How loud is it?</p>
          <Answer name="Calm" on={look.loud === 0} onPress={() => set({ loud: 0 })} />
          <Answer name="Steady" on={look.loud === 1} onPress={() => set({ loud: 1 })} />
          <Answer name="Loud" on={look.loud === 2} onPress={() => set({ loud: 2 })} />
        </div>
        <div role="group" aria-label="It feels like">
          <p>It feels like</p>
          <Answer name="Night" on={look.mood === "night"} onPress={() => set(inMood(look, "night"))} />
          <Answer name="Day" on={look.mood === "day"} onPress={() => set(inMood(look, "day"))} />
        </div>
      </div>
    </div>
  );
}

const Answer = ({ name, on, onPress }: { name: string; on: boolean; onPress: () => void }) => (
  <button type="button" aria-pressed={on} onClick={onPress}>
    {name}
  </button>
);

function LinkField({ link, setLink, busy, say, add, go }: Adding) {
  const field = useRef<HTMLInputElement>(null);
  const away = removedTapes();
  const back = (id: string) => {
    putBack(id);
    player.insert(id);
    go("tapes");
  };
  useEffect(() => field.current?.focus({ preventScroll: true }), []);
  return (
    <form
      className="panel"
      onSubmit={(event) => {
        event.preventDefault();
        if (!busy) void add(link);
      }}
      onKeyDown={(event) => event.key === "Escape" && go("tapes")}
    >
      <input
        ref={field}
        className="field"
        type="text"
        inputMode="url"
        enterKeyHint="go"
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        aria-label="Playlist link"
        placeholder="Paste a playlist link"
        value={link}
        readOnly={busy}
        onChange={(event) => setLink(event.target.value)}
        onPaste={(event) => {
          const text = event.clipboardData.getData("text");
          if (busy || !listIn(text)) return;
          event.preventDefault();
          setLink(text.trim());
          void add(text); // no need to press anything
        }}
      />
      {away.length > 0 && say === HINT ? (
        <div className="back" role="group" aria-label="Put back">
          <p>Or put back</p>
          {away.map((tape) => (
            <button key={tape.id} type="button" style={{ "--stripe": tape.shell.stripe } as CSSProperties} onClick={() => back(tape.id)}>
              {tape.name}
            </button>
          ))}
        </div>
      ) : (
        <p className="hint" role="status" data-busy={busy}>
          {say}
        </p>
      )}
    </form>
  );
}
