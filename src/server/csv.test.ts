import { describe, expect, it } from "vitest";

import { toCsv } from "@/server/csv";

describe("toCsv", () => {
  it("quotes cells that contain commas, quotes or line breaks", () => {
    expect(
      toCsv([
        ["Name", "Note"],
        ["Stone, Avery", 'said "hi"\nthen left'],
      ]),
    ).toBe('Name,Note\r\n"Stone, Avery","said ""hi""\nthen left"\r\n');
  });

  it("stops caller-supplied text from running as a spreadsheet formula", () => {
    expect(toCsv([['=HYPERLINK("http://evil")', "+1", "-2", "@x", 5, null]])).toBe(
      '"\'=HYPERLINK(""http://evil"")",\'+1,\'-2,\'@x,5,\r\n',
    );
  });
});
