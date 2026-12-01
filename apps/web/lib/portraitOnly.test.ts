import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PORTRAIT_ONLY_QUERY } from "./portraitOnly";

describe("PORTRAIT_ONLY_QUERY", () => {
  it("is the media query globals.css shows the rotate overlay under", () => {
    const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
    expect(css).toContain(`@media ${PORTRAIT_ONLY_QUERY} {`);
  });
});
