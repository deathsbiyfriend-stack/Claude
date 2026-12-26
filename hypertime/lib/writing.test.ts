import { describe, expect, it } from "vitest";
import { applyEdit, block, prefix, wrap } from "./writing";

const on = (text: string, chosen: string) => [text.indexOf(chosen), text.indexOf(chosen) + chosen.length] as const;
const wrapped = (text: string, chosen: string, open: string, close: string) => applyEdit(text, wrap(text, ...on(text, chosen), open, close));

describe("wrap", () => {
  it("goes around the words and leaves the spaces outside", () => {
    expect(wrapped("He fell at last.", " fell ", "**", "**")).toBe("He **fell** at last.");
  });
  it("keeps the same words selected, so a second press undoes it", () => {
    const text = "He fell at last.";
    const first = wrap(text, 3, 7, "*", "*");
    const after = applyEdit(text, first);
    expect(after).toBe("He *fell* at last.");
    expect(after.slice(...first.select)).toBe("fell");
    expect(applyEdit(after, wrap(after, ...first.select, "*", "*"))).toBe(text);
  });
  it("adds italics inside bold instead of breaking the bold", () => {
    expect(wrapped("He **fell** at last.", "fell", "*", "*")).toBe("He ***fell*** at last.");
  });
  it("wraps each paragraph by itself and stays inside quotes and lists", () => {
    const text = "One.\n\n> Two.\n- Three";
    expect(applyEdit(text, wrap(text, 0, text.length, "[color=#e5383b]", "[/color]"))).toBe("[color=#e5383b]One.[/color]\n\n> [color=#e5383b]Two.[/color]\n- [color=#e5383b]Three[/color]");
  });
  it("puts the cursor between the marks when nothing is selected", () => {
    expect(wrap("ab", 1, 1, "**", "**")).toEqual({ from: 1, to: 1, insert: "****", select: [3, 3] });
  });
});

describe("prefix", () => {
  it("quotes every line, then unquotes them", () => {
    const quoted = applyEdit("a\nb", prefix("a\nb", 0, 3, "> "));
    expect(quoted).toBe("> a\n> b");
    expect(applyEdit(quoted, prefix(quoted, 0, quoted.length, "> "))).toBe("a\nb");
  });
  it("works from the middle of a line", () => {
    expect(applyEdit("one\ntwo", prefix("one\ntwo", 5, 5, "## "))).toBe("one\n## two");
  });
});

describe("block", () => {
  it("leaves one blank line on each side", () => {
    expect(applyEdit("a\nb", block("a\nb", 1, "X"))).toBe("a\n\nX\n\nb");
    expect(applyEdit("", block("", 0, "X"))).toBe("X\n\n");
  });
});
