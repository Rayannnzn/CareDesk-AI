import { describe, expect, it } from "vitest";

import { TOOL_NAMES } from "@/server/retell/tools";

import { readFileSync } from "node:fs";

describe("Retell agent setup guide", () => {
  it("documents every tool the backend implements, and no others", () => {
    const guide = readFileSync("docs/retell-agent.md", "utf8");
    const documented = [...guide.matchAll(/^### ([a-z_]+)$/gm)].map((match) => match[1]);
    expect(documented.sort()).toEqual([...TOOL_NAMES].sort());
  });
});
