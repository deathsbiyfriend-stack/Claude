/**
 * Turns what somebody copied from Google Docs, Word or a web page into the marks a post is written with,
 * so bold stays bold and paragraphs stay apart. Pure, so it can be tested without a browser.
 */
export type Leaf = { nodeType: number; nodeName: string; nodeValue: string | null; childNodes: ArrayLike<Leaf>; getAttribute?: (name: string) => string | null };

/** `href` is empty for a link that goes nowhere from here. Its words stay, without the blue line under them. */
type Look = { b: boolean; i: boolean; u: boolean; s: boolean; color: string | null; href: string | null };
type Run = Look & { text: string; size: number };
/** What is between a line and the one before it: an empty line, a new paragraph with no space above it, or Shift and Enter. */
type Gap = "blank" | "line" | "soft";
type Line = { kind: "text" | "title" | "item" | "quote" | "rule"; runs: Run[]; side: "center" | "right" | null; gap: Gap; lead: string; more: boolean; level: number };
type Item = { indent: string; mark: string; begun: boolean };
type Place = { look: Look; size: number; side: Line["side"]; kind: Line["kind"]; level: number; item: Item | null; pre: boolean };

const BLOCKS = new Set("P DIV H1 H2 H3 H4 H5 H6 UL OL LI BLOCKQUOTE PRE TABLE TR TD TH SECTION ARTICLE HEADER FOOTER MAIN ASIDE FIGURE FIGCAPTION DL DT DD CENTER ADDRESS".split(" "));
const SPACED = new Set("P H1 H2 H3 H4 H5 H6 UL OL BLOCKQUOTE".split(" "));
const HIDDEN = new Set("STYLE SCRIPT TITLE HEAD TEMPLATE SVG BUTTON SELECT NOSCRIPT".split(" "));
const NAMED = new Set("red blue green yellow purple orange teal navy maroon olive lime aqua fuchsia pink gold".split(" "));
/** Two lines this short that sit right under each other are a poem, a list of facts or a text chat, and stay that way. */
const SHORT = 100;

const styleOf = (el: Leaf) => {
  const out: Record<string, string> = {};
  for (const rule of (el.getAttribute?.("style") ?? "").split(";")) {
    const at = rule.indexOf(":");
    if (at > 0) out[rule.slice(0, at).trim().toLowerCase()] = rule.slice(at + 1).trim().toLowerCase();
  }
  return out;
};
const heavy = (v: string) => (/^(bold|bolder)/.test(v) || parseInt(v) >= 600 ? true : /^(normal|lighter|\d)/.test(v) ? false : null);
const points = (v = "") => (parseFloat(v) || 0) * (v.endsWith("px") ? 0.75 : v.endsWith("pt") ? 1 : 0);

/** A colour somebody picked. Black, white, grey and nearly grey are only what the page was printed in. */
function colorOf(v: string | null | undefined): string | null {
  if (!v) return null;
  if (NAMED.has(v)) return v;
  const hex = v.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/)?.[1];
  const rgb = v.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/)?.slice(1).map(Number) ?? (hex && (hex.length === 3 ? [...hex].map((c) => parseInt(c + c, 16)) : [0, 2, 4].map((n) => parseInt(hex.slice(n, n + 2), 16))));
  if (!rgb || Math.max(...rgb) - Math.min(...rgb) < 40) return null;
  return `#${rgb.map((n) => Math.min(n, 255).toString(16).padStart(2, "0")).join("")}`;
}

function linkOf(href: string | null | undefined): string | null {
  if (!href || !/^(https?:\/\/|mailto:)/i.test(href)) return null;
  const real = href.match(/^https:\/\/www\.google\.com\/url\?(?:.*&)?q=([^&]+)/)?.[1];
  let to = href;
  if (real) {
    try {
      to = decodeURIComponent(real);
    } catch {}
  }
  return /^(https?:\/\/|mailto:)/i.test(to) ? to.replace(/\s/g, "%20").replace(/\(/g, "%28").replace(/\)/g, "%29") : null;
}

/** Reads the page into lines, each with its words and how they look. */
function read(root: Leaf) {
  const lines: Line[] = [];
  let open: Line | null = null;
  let gap: Gap = "line";
  let pictures = 0;
  let written = false;

  const close = () => {
    if (open) lines.push(open);
    open = null;
  };
  const say = (text: string, at: Place) => {
    if (!open) {
      if (!text.trim()) return;
      const item = at.item;
      open = { kind: item ? "item" : at.kind, runs: [], side: item ? null : at.side, gap, lead: item ? item.indent + (item.begun ? " ".repeat(item.mark.length) : item.mark) : "", more: item?.begun ?? false, level: at.level };
      if (item) item.begun = true;
      gap = "line";
      text = text.trimStart();
    }
    if (open.runs.at(-1)?.text.endsWith(" ")) text = text.trimStart();
    if (text) open.runs.push({ ...at.look, text, size: at.size });
  };
  /** An Enter at the very end of a paragraph does nothing. */
  const settle = () => {
    if (gap === "soft") gap = "line";
  };
  const newline = () => {
    if (open) {
      close();
      gap = "soft";
    } else gap = "blank";
  };

  const walk = (el: Leaf, at: Place) => {
    if (el.nodeType === 3) {
      const text = (el.nodeValue ?? "").replace(/[\u200b\ufeff]/g, "").replace(/[\u000b\u2028]/g, "\n");
      const parts = at.pre || /[\u000b\u2028]/.test(el.nodeValue ?? "") ? text.split(/\r?\n/) : [text];
      parts.forEach((part, n) => {
        if (n > 0) newline();
        say(part.replace(/[\s\u00a0]+/g, " "), at);
      });
      return;
    }
    if (el.nodeType !== 1) return;
    const tag = el.nodeName.toUpperCase();
    const css = styleOf(el);
    if (HIDDEN.has(tag) || css.display === "none" || css["mso-list"] === "ignore") return;
    if (/^docs-internal-guid/.test(el.getAttribute?.("id") ?? "") || Object.keys(css).some((k) => k.startsWith("mso-"))) written = true;
    if (tag === "BR") return newline();
    if (tag === "IMG") {
      // Checkboxes and spacers are drawn as pictures too, and those are not worth a mention.
      if (!/^data:/.test(el.getAttribute?.("src") ?? "")) pictures++;
      return;
    }
    if (tag === "HR") {
      close();
      lines.push({ kind: "rule", runs: [], side: null, gap: "blank", lead: "", more: false, level: 0 });
      gap = "blank";
      return;
    }

    const look = { ...at.look };
    if (tag === "B" || tag === "STRONG" || tag === "TH") look.b = true;
    if (tag === "I" || tag === "EM" || tag === "CITE") look.i = true;
    if (tag === "U" || tag === "INS") look.u = true;
    if (tag === "S" || tag === "STRIKE" || tag === "DEL") look.s = true;
    const face = `${css.font ?? ""} ${css["font-family"] ?? ""}`;
    const weight = heavy(css["font-weight"] ?? "");
    if (weight !== null) look.b = weight;
    else if (/^(?:\S+ )*?(bold|[6-9]00) /.test(css.font ?? "") || /-(semi)?bold/.test(face)) look.b = true;
    if (/^(italic|oblique)/.test(css["font-style"] ?? "") || /(^| )italic |-(bold)?(italic|oblique)/.test(face)) look.i = true;
    else if (css["font-style"] === "normal") look.i = false;
    const drawn = `${css["text-decoration"] ?? ""} ${css["text-decoration-line"] ?? ""}`;
    if (drawn.includes("underline")) look.u = true;
    if (drawn.includes("line-through")) look.s = true;
    const color = css.color ?? el.getAttribute?.("color")?.toLowerCase();
    if (color && color !== "inherit") look.color = colorOf(color);
    if (tag === "A" && el.getAttribute?.("href")) look.href = linkOf(el.getAttribute("href")) ?? "";

    const next: Place = { ...at, look, size: points(css["font-size"]) || at.size, pre: tag === "PRE" || (css["white-space"] ? /^pre/.test(css["white-space"]) && tag !== "SPAN" : at.pre) };
    const side = tag === "CENTER" ? "center" : (css["text-align"] ?? el.getAttribute?.("align")?.toLowerCase());
    if (side && BLOCKS.has(tag)) next.side = /center/.test(side) ? "center" : side === "right" && el.getAttribute?.("dir") !== "rtl" ? "right" : null;
    if (/^H[1-6]$/.test(tag)) Object.assign(next, { kind: "title", level: Number(tag[1]) <= 3 ? 2 : 3 }); // Headings in a post are H3 on the page.
    if (tag === "BLOCKQUOTE") next.kind = "quote";

    if (tag === "UL" || tag === "OL") {
      close();
      // A list inside a list starts where the words of the point above it do.
      const indent = at.item ? at.item.indent + " ".repeat(at.item.mark.length) : "";
      let n = Number(el.getAttribute?.("start") ?? 1) || 1;
      let mark = "";
      if (lines.length > 0 && !indent) gap = "blank";
      for (const child of Array.from(el.childNodes)) {
        const point = child.nodeName.toUpperCase() === "LI";
        if (point) {
          if (mark) gap = "line";
          mark = tag === "OL" ? `${n++}. ` : "- ";
        }
        walk(child, { ...next, kind: "text", item: { indent, mark, begun: !point } });
      }
      if (!indent) gap = "blank";
      return;
    }
    // Word writes its lists as paragraphs, with the bullet or number as hidden text in front.
    if (tag === "P" && /level(\d)/.test(css["mso-list"] ?? "")) {
      const deep = Number(css["mso-list"].match(/level(\d)/)![1]) - 1;
      const number = plainOf(el).match(/^\s*(\d+)[.)]/)?.[1];
      next.item = { indent: "   ".repeat(deep), mark: number ? `${number}. ` : "- ", begun: false };
    }

    if (!BLOCKS.has(tag)) return Array.from(el.childNodes).forEach((child) => walk(child, next));
    const [top = "", , bottom = top] = (css.margin ?? "").split(/\s+/);
    const roomy = (own: string | undefined, all: string) => !next.item && (own || all ? parseFloat(own || all) > 0 : SPACED.has(tag));
    close();
    settle();
    if (roomy(css["margin-top"], top)) gap = "blank";
    const before = lines.length;
    Array.from(el.childNodes).forEach((child) => walk(child, next));
    close();
    settle();
    if (roomy(css["margin-bottom"], bottom) || (tag === "P" && lines.length === before)) gap = "blank";
  };

  walk(root, { look: { b: false, i: false, u: false, s: false, color: null, href: null }, size: 0, side: null, kind: "text", level: 0, item: null, pre: false });
  close();
  return { lines, pictures, written };
}
const plainOf = (el: Leaf): string => (el.nodeType === 3 ? (el.nodeValue ?? "") : Array.from(el.childNodes).map(plainOf).join(""));

/** Whichever value covers the most letters. */
function most<T>(lines: Line[], of: (run: Run) => T): T | undefined {
  const count = new Map<T, number>();
  for (const { runs } of lines) for (const run of runs) count.set(of(run), (count.get(of(run)) ?? 0) + run.text.length);
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0];
}

const isSpace = (c: string) => /\s/.test(c);
const isSign = (c: string) => /[\p{P}\p{S}]/u.test(c);
const isWord = (c: string | undefined) => c !== undefined && !isSpace(c) && !isSign(c);
type Letter = Look & { c: string };
/** Takes up no room, and Markdown counts it as a space. Keeps two sets of stars from being read as one when there is no other way to write them. */
const APART = "\ufeff";
const STARS = { s: "~~", b: "**", i: "*" } as const;
type Star = keyof typeof STARS;

/** One line of words with its marks around them. */
function dress(runs: Run[]): string {
  const letters: Letter[] = runs.flatMap((run) => {
    const said = run.text.trim();
    const { b, i, u, s, color, href } = run;
    // "*She lands*" was typed with its stars, so it has its mark already.
    const look = { b: b && !/^\*\*|\*\*$/.test(said), i: i && !/^[*_]|[*_]$/.test(said), u: u && href === null, s, color: href === null ? color : null, href: href || null };
    const text = run.text.replace(/<(?=[a-z/!?])/gi, "\\<").replace(/(^|[\s\p{P}])~(?=[^\s~])/gu, "$1\\~");
    return Array.from(text, (c) => ({ ...look, c }));
  });
  while (letters.length > 0 && isSpace(letters.at(-1)!.c)) letters.pop();

  type Make = (from: number, to: number) => string;
  /** Stretches that have the same value for something. */
  const split = (key: keyof Look, from: number, to: number) => {
    const out: [number, number][] = [];
    for (let n = from; n < to; n++) {
      if (n > from && letters[n][key] === letters[n - 1][key]) out.at(-1)![1] = n + 1;
      else out.push([n, n + 1]);
    }
    return out;
  };
  /** A mark only works right against a word, so it lets go of spaces, and stars of a quote or dash with a letter on its other side. */
  const around = (from: number, to: number, open: string, close: string, make: Make, clash?: () => string) => {
    const signs = clash !== undefined;
    let [a, z] = [from, to];
    while (a < z && (isSpace(letters[a].c) || (signs && isSign(letters[a].c) && isWord(letters[a - 1]?.c)))) a++;
    while (a < z && (isSpace(letters[z - 1].c) || (signs && isSign(letters[z - 1].c) && isWord(letters[z]?.c)))) z--;
    if (a === z) return make(from, to);
    const inside = make(a, z);
    // Two kinds of stars in a row cannot start or end in the middle of a word, so there one of them has to go.
    const other = (c: string) => /[*_~]/.test(c) && c !== open[0];
    if (clash && ((isWord(letters[a - 1]?.c) && other(inside[0])) || (isWord(letters[z]?.c) && other(inside.at(-1)!)))) return clash();
    return make(from, a) + open + inside + close + make(z, to);
  };
  const stars = (keys: Star[]): Make => (from, to) => {
    const part = letters.slice(from, to);
    const left = keys.filter((k) => part.some((l) => l[k]));
    if (left.length === 0) return part.map((l) => l.c).join("");
    const whole = left.find((k) => part.every((l) => l[k]));
    if (whole) return around(from, to, STARS[whole], STARS[whole], stars(left.filter((k) => k !== whole)), () => stars(left.filter((k) => k !== (left.includes("s") ? "s" : "i")))(from, to));
    const ways = [...left]
      .sort((a, b) => split(a, from, to).length - split(b, from, to).length)
      .map((by) =>
        split(by, from, to)
          .map(([a, z]) => ({ a, z, more: stars(left)(a, z) }))
          .reduce((said, { a, z, more }) => {
            if (!said.endsWith("*") || !more.startsWith("*")) return said + more;
            // Bold right up against italics would be read as three stars, so the italics are written the other way.
            if (/^\*[^*]+\*$/.test(more) && !isWord(letters[z]?.c)) return `${said}_${more.slice(1, -1)}_`;
            const before = said.match(/^(.*?)\*([^*]+)\*$/);
            return before && !/[*_\p{L}\p{N}]$/u.test(before[1] || (letters[a - before[2].length - 1]?.c ?? "")) ? `${before[1]}_${before[2]}_${more}` : said + APART + more;
          }, ""),
      );
    return ways.find((w) => !w.includes(APART)) ?? ways[0];
  };
  const line: Make = (from, to) => split("u", from, to).map(([a, z]) => (letters[a].u ? around(a, z, "[u]", "[/u]", stars(["s", "b", "i"])) : stars(["s", "b", "i"])(a, z))).join("");
  const ours: Make = (from, to) => split("color", from, to).map(([a, z]) => (letters[a].color ? around(a, z, `[color=${letters[a].color}]`, "[/color]", line) : line(a, z))).join("");
  return split("href", 0, letters.length)
    .map(([a, z]) => {
      const href = letters[a].href;
      if (!href) return ours(a, z);
      const said = letters.slice(a, z).map((l) => l.c).join("").trim();
      // A name somebody was called by here, copied from a post, goes back to being a call.
      if (/^@[\w-]+$/.test(said) && href.endsWith(`/u/${said.slice(1)}`)) return around(a, z, "", "", ours);
      if (said === href) return around(a, z, "", "", ours);
      return around(a, z, "[", `](${href})`, (from, to) => ours(from, to).replace(/[[\]]/g, "\\$&"));
    })
    .join("");
}

const wordsOf = (line: Line) => line.runs.map((r) => r.text).join("").trim();
/** The same sign over and over on a line of its own: a break between scenes. */
const SCENE = /^([-_=~*—–])(?:\s*\1){2,}$/;
/** Signs that would turn a paragraph, or a part of it, into something else. */
const guard = (text: string) =>
  text
    // "[/u](like this)" is how a link is written.
    .replace(/(\[(?:color=[^\]]*|\/color|\/?u)\])\(/g, "$1\\(")
    .replace(/^-(?=\s)/, "–")
    .replace(/^(?=[+*]\s|~{3}|`{3})/, "\\");

function write({ lines, written }: ReturnType<typeof read>): string {
  const usual = most(lines, (r) => r.size);
  const everyday = written ? undefined : most(lines, (r) => r.color);
  const airy = lines.slice(1).some((l) => l.gap === "blank");
  for (const line of lines) {
    const said = wordsOf(line);
    if (line.kind === "text" && SCENE.test(said)) line.kind = "rule";
    // Docs has a "Title" that is only big letters.
    if (line.kind === "text" && usual && said.length <= SHORT && line.runs.every((r) => r.size >= usual * 1.35 || !r.text.trim())) Object.assign(line, { kind: "title", level: 2 });
    if (everyday) for (const run of line.runs) if (run.color === everyday) run.color = null;
    if (line.kind === "title") for (const run of line.runs) run.b = false;
  }

  let out = "";
  lines.forEach((line, n) => {
    const said = wordsOf(line);
    const bare = !/[\p{L}\p{N}]/u.test(said);
    // A row of stars and waves is a decoration, so none of it is a mark.
    const words = line.kind === "rule" ? "***" : bare && /[*_~`]/.test(said) ? said.replace(/[*_~`]/g, "\\$&") : guard(dress(line.runs));
    const placed = line.side && line.kind !== "rule" ? `[${line.side}]${words.replace(/^\(/, "\\(")}[/${line.side}]` : words;
    const last = lines[n - 1];
    if (last) {
      const close = said.length <= SHORT && wordsOf(last).length <= SHORT && (line.gap === "soft" || (line.gap === "line" && airy));
      if (last.kind !== line.kind) out += "\n\n";
      else if (line.kind === "item") out += line.more ? "  \n" : line.gap === "blank" ? "\n\n" : "\n";
      else if (line.kind === "quote") out += close ? "  \n" : "\n>\n";
      else out += line.kind === "text" && close ? "  \n" : "\n\n";
    }
    out += (line.kind === "title" ? `${"#".repeat(line.level)} ` : line.kind === "quote" ? "> " : line.lead) + placed;
  });
  return out;
}

/** Lines that only mean something next to each other: lists, quotes and tables. */
const JOINED = /^\s*(?:[-*+]\s|\d+[.)]\s|>|\|)/;
/** Words with no looks of their own. Every paragraph gets its empty line, and no indent turns one into code. */
export function tidy(text: string): string {
  const whole = text.replace(/\r\n?/g, "\n").replace(/[\u000b\u2028]/g, "\n");
  if (!whole.includes("\n") || /^\s*```/m.test(whole)) return whole;
  const airy = /\S[^\n]*\n[ \t\u00a0]*\n+[^\n]*\S/.test(whole);
  const lines = whole.split("\n").map((l) => (JOINED.test(l) ? l : l.replace(/^[\s\u00a0]+/, "")));
  let out = "";
  lines.forEach((raw, n) => {
    const line = SCENE.test(raw.trim()) ? "***" : raw;
    const last = lines[n - 1];
    if (n === 0) out = line;
    else if (!raw.trim() || !last.trim()) out += `\n${line.trim() ? line : ""}`;
    else if (JOINED.test(raw) && JOINED.test(last) && line !== "***") out += `\n${line}`;
    else if (airy && line !== "***" && !SCENE.test(last.trim()) && Math.max(raw.length, last.length) <= SHORT) out += `${/ {2}$/.test(last) ? "" : "  "}\n${line}`;
    else out += `\n\n${line}`;
  });
  return out;
}

/** What to put in the box for something that was copied, and how many pictures had to stay behind. */
export function fromCopy(page: Leaf | null, plain: string): { text: string; pictures: number } {
  const seen = page && read(page);
  if (!seen || seen.lines.length === 0) return { text: tidy(plain), pictures: seen?.pictures ?? 0 };
  const text = write(seen);
  // A few words from the middle of a sentence keep the spaces they were copied with.
  if (seen.lines.length > 1 || seen.lines[0].kind !== "text") return { text, pictures: seen.pictures };
  return { text: (/^[ \u00a0]/.test(plain) ? " " : "") + text + (/[ \u00a0]$/.test(plain) ? " " : ""), pictures: seen.pictures };
}

/** Makes it fit where the cursor is, so that a paragraph does not run into the words around it. */
export function fit(text: string, before: string, after: string): string {
  const startsLine = before === "" || before.endsWith("\n");
  let out = startsLine ? text.replace(/^[ \t\u00a0]+(?![-*+>|\d])/, "") : text;
  if (!out.trim()) return out;
  const block = /^(?:#{1,6} |[-*+] |\d+\. |> |\*\*\*(?:\n|$))/;
  const many = out.includes("\n");
  const last = out.slice(out.lastIndexOf("\n") + 1);
  if (before.trim() && (startsLine ? many || block.test(out) : block.test(out)) && !/\n[ \t]*\n$/.test(before)) out = (startsLine ? "\n" : "\n\n") + out.trimStart();
  if (after.trim() && (many || block.test(out.trimStart()))) {
    if (after.startsWith("\n") ? !/^\n[ \t]*\n/.test(after) : block.test(last) && !out.endsWith("\n")) out += after.startsWith("\n") ? "\n" : "\n\n";
  }
  return out;
}
