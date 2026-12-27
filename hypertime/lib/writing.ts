/** What the buttons above a writing box do to the text. Pure, so they can be tested without a browser. */
export type Edit = { from: number; to: number; insert: string; select: [number, number] };

/** Marks that start a line, which have to stay outside anything wrapped around the rest of it. */
const LEAD = /^(?:\s*(?:>|#{1,6}|[-*+]|\d+[.)])\s+)*\s*/;

/**
 * Puts `open` and `close` around the selection, or takes them off if they are already there.
 * Each line is wrapped by itself, because Markdown's own marks stop working across a blank line.
 */
export function wrap(text: string, start: number, end: number, open: string, close: string): Edit {
  if (start === end) return { from: start, to: end, insert: open + close, select: [start + open.length, start + open.length] };
  const chosen = text.slice(start, end);
  if (text.slice(start - open.length, start) === open && text.slice(end, end + close.length) === close && !doubled(text, start, end, open))
    return { from: start - open.length, to: end + close.length, insert: chosen, select: [start - open.length, end - open.length] };

  const insert = chosen
    .split("\n")
    .map((line, i) => {
      // Only the first line can begin part of the way along.
      const lead = i === 0 && start > 0 && text[start - 1] !== "\n" ? line.match(/^\s*/)![0] : line.match(LEAD)![0];
      const body = line.slice(lead.length).trimEnd();
      const tail = line.slice(lead.length + body.length);
      return body ? lead + open + body + close + tail : line;
    })
    .join("\n");
  const single = !chosen.includes("\n") && insert !== chosen;
  const lead = single ? insert.indexOf(open) + open.length : 0;
  return { from: start, to: end, insert, select: single ? [start + lead, start + insert.lastIndexOf(close)] : [start, start + insert.length] };
}

/** "*" next to "**bold**" belongs to the bold, so italics must not eat one of its stars. */
function doubled(text: string, start: number, end: number, open: string) {
  if (open !== "*") return false;
  const run = (from: number, step: number) => {
    let n = 0;
    while (text[from + n * step] === "*") n++;
    return n;
  };
  return run(start - 1, -1) === 2 && run(end, 1) === 2;
}

/**
 * Colour, size and font: marks that carry a value. Picking another value replaces the one that is there,
 * and no value takes the mark off, so nobody ends up with sizes inside sizes.
 */
export function dress(text: string, start: number, end: number, kind: "color" | "size" | "font", value: string | null): Edit {
  const close = `[/${kind}]`;
  const before = text.slice(0, start).match(new RegExp(`\\[${kind}=[^\\]\\n]*\\]$`, "i"))?.[0];
  const open = value === null ? "" : `[${kind}=${value}]`;
  // The words between a pair of marks are selected, so change the pair.
  if (before && text.slice(end, end + close.length).toLowerCase() === close) {
    const from = start - before.length;
    return { from, to: end + close.length, insert: open + text.slice(start, end) + (open && close), select: [from + open.length, from + open.length + end - start] };
  }
  const chosen = text.slice(start, end);
  const inside = [...chosen.matchAll(new RegExp(`\\[${kind}=[^\\]\\n]*\\]`, "gi"))].length;
  const ends = chosen.toLowerCase().split(close).length - 1;
  if (inside === 0 || inside !== ends) return open ? wrap(text, start, end, open, close) : { from: start, to: end, insert: chosen, select: [start, end] };
  const bare = chosen.replace(new RegExp(`\\[${kind}=[^\\]\\n]*\\]|\\[/${kind}\\]`, "gi"), "");
  if (!open) return { from: start, to: end, insert: bare, select: [start, start + bare.length] };
  const again = wrap(text.slice(0, start) + bare + text.slice(end), start, start + bare.length, open, close);
  return { ...again, to: again.to + chosen.length - bare.length };
}

const SIDE = /\[\/?(?:left|center|centre|right|justify)\]/gi;
/** Moves whole lines to one side, whatever part of them is selected. Asking for the side they are on already puts them back. */
export function align(text: string, start: number, end: number, side: "left" | "center" | "right" | "justify"): Edit {
  const from = text.lastIndexOf("\n", start - 1) + 1;
  const next = text.indexOf("\n", end);
  const to = next < 0 ? text.length : next;
  const lines = text.slice(from, to).split("\n");
  const [open, close] = [`[${side}]`, `[/${side}]`];
  const full = lines.filter((l) => l.trim());
  const moved = lines.some((l) => l.search(SIDE) >= 0);
  // Back to the left is how a line starts out, so taking the mark off is enough.
  const off = (full.length > 0 && full.every((l) => l.toLowerCase().includes(open))) || (side === "left" && moved);
  const insert = lines
    .map((line) => {
      const bare = line.replace(SIDE, "");
      if (off || (!bare.trim() && lines.length > 1)) return bare;
      const lead = bare.match(LEAD)![0];
      return lead + open + bare.slice(lead.length).trimEnd() + close;
    })
    .join("\n");
  const at = from + insert.length - (off ? 0 : close.length);
  return { from, to, insert, select: lines.length === 1 ? [at, at] : [from, from + insert.length] };
}

/** Starts every line of the selection with `mark`, or removes it if they all have it. */
export function prefix(text: string, start: number, end: number, mark: string): Edit {
  const from = text.lastIndexOf("\n", start - 1) + 1;
  const next = text.indexOf("\n", end);
  const to = next < 0 ? text.length : next;
  const lines = text.slice(from, to).split("\n");
  const all = lines.every((l) => l.startsWith(mark) || !l.trim()) && lines.some((l) => l.startsWith(mark));
  const insert = lines.map((l) => (all ? (l.startsWith(mark) ? l.slice(mark.length) : l) : l.trim() || lines.length === 1 ? mark + l : l)).join("\n");
  return { from, to, insert, select: lines.length === 1 ? [from + insert.length, from + insert.length] : [from, from + insert.length] };
}

/** Puts something on lines of its own, after the selection. */
export function block(text: string, end: number, value: string): Edit {
  const before = text.slice(0, end);
  const after = text.slice(end);
  const gap = before === "" || before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
  const rest = after.startsWith("\n\n") ? "" : after.startsWith("\n") ? "\n" : "\n\n";
  const insert = gap + value + rest;
  return { from: end, to: end, insert, select: [end + insert.length, end + insert.length] };
}

export const applyEdit = (text: string, e: Edit) => text.slice(0, e.from) + e.insert + text.slice(e.to);
