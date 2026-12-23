import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { App } from "../src/App";
import { Cassette } from "../src/cassette/Cassette";
import { TAPES } from "../src/data/tapes";

describe("page", () => {
  it("renders with every tape in the rack", () => {
    const html = renderToString(<App />);
    for (const tape of TAPES) expect(html).toContain(tape.name);
  });
  it.each(TAPES.map((tape) => [tape.name, tape] as const))("%s prints its songs on the label", (_, tape) => {
    expect(tape.songs.length).toBeGreaterThan(0);
    const html = renderToString(<Cassette tape={tape} side="B" title="Sun" artist="憂鬱" duration={200} moving={false} position={() => 80} />);
    expect(html).toContain("Sun");
    expect(html).toContain("憂鬱");
    expect(html).not.toMatch(/NaN|undefined/);
  });
});
