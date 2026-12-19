import { describe, expect, it } from "vitest";
import { parseAsciiTableBlock, splitPassageBlocks } from "@/lib/asciiTable";
import { diagnosticPassages } from "@/data/diagnosticPassages";

const TABLE = `Year  Where Counted                         Number Reported
----  ------------------------------------  -------------------------------------------
1947  Rancho Nuevo beach, Mexico (one day)  Tens of thousands of nesting turtles (film)
1985  Worldwide (entire year)               702 nests
1996  Texas                                 6 nests
2009  Worldwide                             Nearly 20,000 nests
2012  Texas                                 209 nests`;

describe("ascii passage tables", () => {
  it("reads the Kemp's ridley nesting table", () => {
    const table = parseAsciiTableBlock(TABLE);
    expect(table?.headers.map((cell) => cell.text)).toEqual([
      "Year",
      "Where Counted",
      "Number Reported",
    ]);
    expect(table?.rows.map((row) => row.map((cell) => cell.text))).toEqual([
      ["1947", "Rancho Nuevo beach, Mexico (one day)", "Tens of thousands of nesting turtles (film)"],
      ["1985", "Worldwide (entire year)", "702 nests"],
      ["1996", "Texas", "6 nests"],
      ["2009", "Worldwide", "Nearly 20,000 nests"],
      ["2012", "Texas", "209 nests"],
    ]);
  });

  it("finds the table inside the diagnostic turtle passage", () => {
    const passage = diagnosticPassages.find((item) => item.id === "RC-DX-INF1");
    expect(passage).toBeTruthy();
    const blocks = splitPassageBlocks(passage!.body);
    const table = blocks.find((block) => block.kind === "table");
    expect(table?.kind).toBe("table");
    if (table?.kind !== "table") return;
    expect(table.table.rows).toHaveLength(5);
    expect(table.table.rows[1][2].text).toBe("702 nests");
    expect(passage!.body.slice(table.table.rows[1][2].start + table.start, table.table.rows[1][2].end + table.start)).toBe(
      "702 nests",
    );
  });

  it("leaves ordinary paragraphs alone", () => {
    expect(parseAsciiTableBlock("A paragraph with no table.")).toBeNull();
    expect(splitPassageBlocks("One.\n\nTwo.").every((block) => block.kind === "prose")).toBe(true);
  });
});
