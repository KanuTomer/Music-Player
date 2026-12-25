import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { App } from "../src/App";
import { isLatin, toColumns } from "../src/Display";
import { Cassette } from "../src/cassette/Cassette";
import { TAPES } from "../src/data/tapes";

describe("display", () => {
  it("writes capitals without accents and leaves out what it has no shape for", () => {
    expect(toColumns("Café")).toEqual(toColumns("CAFE"));
    expect(toColumns("Don’t")).toEqual(toColumns("DON'T"));
    expect(toColumns("憂鬱")).toEqual([]);
    for (let code = 32; code < 96; code += 1) expect(toColumns(`A${String.fromCharCode(code)}A`).length).toBe(18);
  });
});

describe("scripts", () => {
  it.each([["Café del Mar", true], ["Łódź 99", true], ["1999", true], ["BESTie (베스티)", true], ["गुज़ारिश", false], ["憂鬱", false], ["Чупа", false]])("%s", (text, latin) => expect(isLatin(text)).toBe(latin));
});

describe("page", () => {
  it("renders with every tape in the tabs", () => {
    const html = renderToString(<App />);
    for (const tape of TAPES) expect(html).toContain(tape.name);
  });
  it.each(TAPES.map((tape) => [tape.name, tape] as const))("%s has its own name and part on the label", (_, tape) => {
    expect(tape.songs.length).toBeGreaterThan(0);
    const html = renderToString(<Cassette tape={tape} side="B" ending={false} duration={200} moving={false} position={() => 80} out />).replaceAll("<!-- -->", "");
    expect(html).toContain(tape.name);
    expect(html).toContain("Part B");
    expect(html).not.toMatch(/NaN|undefined/);
  });
  it("shows the tape in the shell only while it runs round the page", () => {
    const draw = (out: boolean, at: number) => renderToString(<Cassette tape={TAPES[0]!} side="A" ending={!out} duration={200} moving={false} position={() => at} out={out} />);
    expect(draw(true, 0)).not.toContain("strand-gone");
    expect(draw(false, 0)).toContain("strand-gone");
    // Drawn whole with either reel full, when the tape has the least room.
    for (const at of [0, 100, 200]) expect(draw(true, at)).not.toMatch(/NaN/);
  });
});
