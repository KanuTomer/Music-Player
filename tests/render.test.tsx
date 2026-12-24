import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { App } from "../src/App";
import { toColumns } from "../src/Display";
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

describe("page", () => {
  it("renders with every tape in the tabs", () => {
    const html = renderToString(<App />);
    for (const tape of TAPES) expect(html).toContain(tape.name);
  });
  it.each(TAPES.map((tape) => [tape.name, tape] as const))("%s has its own name and part on the label", (_, tape) => {
    expect(tape.songs.length).toBeGreaterThan(0);
    const html = renderToString(<Cassette tape={tape} side="B" duration={200} moving={false} position={() => 80} />).replaceAll("<!-- -->", "");
    expect(html).toContain(tape.name);
    expect(html).toContain("Part B");
    expect(html).not.toMatch(/NaN|undefined/);
  });
});
