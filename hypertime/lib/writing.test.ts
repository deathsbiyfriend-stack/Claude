import { describe, expect, it } from "vitest";
import { align, applyEdit, block, dress, prefix, wrap, type Edit } from "./writing";

/** Runs an edit on text where "|" marks both ends of the selection, and shows the result the same way. */
const press = (marked: string, make: (text: string, start: number, end: number) => Edit) => {
  const [a, b, c] = marked.split("|");
  const e = make(a + b + c, a.length, a.length + b.length);
  const out = applyEdit(a + b + c, e);
  return `${out.slice(0, e.select[0])}|${out.slice(...e.select)}|${out.slice(e.select[1])}`;
};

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

describe("size, font and colour", () => {
  const dressed = (text: string, kind: "size" | "font" | "color", value: string | null) => press(text, (t, s, e) => dress(t, s, e, kind, value));
  it("wraps what is selected, and swaps the mark when another is picked", () => {
    expect(dressed("a |bam| c", "size", "huge")).toBe("a [size=huge]|bam|[/size] c");
    expect(dressed("a [size=huge]|bam|[/size] c", "size", "big")).toBe("a [size=big]|bam|[/size] c");
    expect(dressed("a [size=huge]|bam|[/size] c", "size", null)).toBe("a |bam| c");
  });
  it("replaces marks inside the selection too", () => {
    expect(dressed("|[font=horror]a[/font] b|", "font", "marker")).toBe("[font=marker]|a b|[/font]");
    expect(dressed("|[font=horror]a[/font] b|", "font", null)).toBe("|a b|");
  });
  it("leaves the other kinds alone", () => {
    expect(dressed("[color=#ff0000]|a|[/color]", "size", "big")).toBe("[color=#ff0000][size=big]|a|[/size][/color]");
  });
  it("takes nothing off when there is nothing to take off", () => expect(dressed("a |b| c", "font", null)).toBe("a |b| c"));
});

describe("alignment", () => {
  const moved = (text: string, side: "left" | "center" | "right") => press(text, (t, s, e) => align(t, s, e, side));
  it("moves the whole line, wherever the cursor is", () => {
    expect(moved("one\ntw||o\nthree", "center")).toBe("one\n[center]two||[/center]\nthree");
    expect(moved("## KENT| FARM|", "center")).toBe("## [center]KENT FARM||[/center]");
  });
  it("changes sides, and puts a line back", () => {
    expect(moved("[center]a||[/center]", "right")).toBe("[right]a||[/right]");
    expect(moved("[center]a||[/center]", "center")).toBe("a||");
    expect(moved("[center]a||[/center]", "left")).toBe("a||");
    expect(moved("a||", "left")).toBe("[left]a||[/left]");
  });
  it("moves every line that has words on it", () => expect(moved("|a\n\nb|", "center")).toBe("|[center]a[/center]\n\n[center]b[/center]|"));
  it("starts a new line in the right place", () => expect(moved("a\n\n||", "center")).toBe("a\n\n[center]||[/center]"));
});
