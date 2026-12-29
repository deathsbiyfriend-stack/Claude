import { OUR_MARKS } from "../bare-text";

/**
 * Reads a post the way a letterer would: what goes in a balloon, what in a caption, and what gets drawn across the panel.
 *
 *   "Speech"   *Thoughts*   (Whispers)   –Narration–   !!SCREAMS!!   [KRAKOOM!]   and everything else is a caption.
 *
 * People also use these marks for ordinary things, so an aside (like this one) and a single *stressed* word stay in their sentence.
 * No word of the story is ever left out. ((What the writers say to each other)) is not part of it.
 */
export type SegmentType = "DIALOGUE" | "THOUGHT" | "WHISPER" | "NARRATION" | "SCREAM" | "SFX" | "TEXT";
export type Segment = { type: SegmentType; content: string };

const PLAIN: [RegExp, string][] = [
  [OUR_MARKS, ""],
  [/!\[[^\]]*\]\([^)]*\)/g, ""],
  [/\[([^\]]+)\]\((?:https?:|\/|mailto:)[^)]*\)/g, "$1"],
  [/```\w*\n?|`/g, ""],
  // Rules between scenes, and what starts a heading, a quote or a list.
  [/^[ \t]*(?:[-*_][ \t]*){3,}$/gm, "\n"],
  [/^[ \t]*(?:#{1,6}|>|[-+*]|\d+[.)])[ \t]+/gm, ""],
  [/~~([^~\n]+)~~/g, "$1"],
  [/\*\*\*([^*\n]+)\*\*\*/g, "*$1*"],
  [/\*\*([^*\n]+)\*\*/g, "$1"],
  [/__([^_\n]+)__/g, "$1"],
  [/\\([\\`*_{}[\]()#+.!~>-])/g, "$1"],
];

/** A post without the ((notes)) its writers left each other. One pass, however many brackets there are. */
function withoutNotes(content: string) {
  let out = "";
  let at = 0;
  for (;;) {
    const start = content.indexOf("((", at);
    let end = start < 0 ? -1 : content.indexOf("))", start + 2);
    if (end < 0) return out + content.slice(at);
    for (end += 2; content[end] === ")"; ) end++;
    out += `${content.slice(at, start)} `;
    at = end;
  }
}

/** The paragraphs of a post, without any formatting that a comic page cannot use. */
export function paragraphs(content: string): string[] {
  const text = PLAIN.reduce((t, [find, put]) => t.replace(find, put), withoutNotes(content).replace(/\r\n?/g, "\n"));
  return text
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

const R = String.raw;
const MARKS = new RegExp(
  [
    R`!!(?=[^\s!])(?<scream>[^\n]*?[^\s])!!+(?!\S*!!)`,
    R`\[(?<sfx>[^[\]\n]{1,40})\]`,
    R`"(?<straight>[^"\n]+)"`,
    R`“(?<curly>[^”\n]+)”`,
    R`«(?<guillemet>[^»\n]+)»`,
    R`["“«](?<open>[^"“”«»\n]+)$`,
    R`\((?=\S)(?<whisper>[^()\n]+)\)`,
    R`(?<![\w*])\*(?=[^\s*])(?<thought>[^*\n]+?)(?<=\S)\*(?![\w*])`,
    R`(?<![\w_])_(?=[^\s_])(?<under>[^_\n]+?)(?<=\S)_(?![\w_])`,
    R`(?<=^|\s)(?<dash>[–—]|--)(?=[^\s–—-])(?<narration>(?:(?!\k<dash>)[^\n])+?)(?<=\S)\k<dash>(?=\s|$|[.,;:!?])`,
  ].join("|"),
  "gu",
);

const loud = (text: string) => /\p{L}/u.test(text) && text === text.toUpperCase();
const ended = (text: string) => /[.!?…,—–-]["”»’')\]]*$/.test(text);
const words = (text: string) => text.split(/\s+/).length;
/** Stars and underlines inside speech are only stress. */
const calm = (text: string) =>
  text
    .replace(/(?<![\w*])\*([^*\n]+)\*(?![\w*])/g, "$1")
    .replace(/(?<![\w_])_([^_\n]+)_(?![\w_])/g, "$1")
    .trim();

/** One paragraph, cut into the pieces a letterer draws. */
export function letterParagraph(text: string): Segment[] {
  const out: Segment[] = [];
  const put = (type: SegmentType, content: string) => {
    const said = content.trim();
    if (!said) return;
    const last = out[out.length - 1];
    if (type === "TEXT" && last?.type === "TEXT") last.content += /^[.,;:!?…’')\]]/.test(said) ? said : ` ${said}`;
    // A full stop left over behind a balloon says nothing.
    else if (type !== "TEXT" || /[\p{L}\p{N}]/u.test(said)) out.push({ type, content: said });
  };
  let at = 0;
  for (const match of text.matchAll(MARKS)) {
    const g = match.groups!;
    // Only the nearest marks matter, and there is never more than one space in a row.
    const end = match.index + match[0].length;
    const before = text.slice(Math.max(0, match.index - 8), match.index).trimEnd();
    const after = text.slice(end, end + 8).trimStart();
    // It is a piece of its own at the start, and after a sentence or another piece has ended.
    const fresh = before === "" || /[.!?…:;"”»)\]*–—]$/.test(before) || out.length > 0 && text.slice(at, match.index).trim() === "";
    const onItsOwn = fresh && !/^[\p{Ll}\d]/u.test(after);
    let found: Segment | null = null;
    const speech = g.straight ?? g.curly ?? g.guillemet ?? g.open;
    const thought = g.thought ?? g.under;
    if (g.scream) found = { type: "SCREAM", content: calm(g.scream.replace(/^["“«]|["”»]$/g, "")) };
    else if (g.sfx) found = loud(g.sfx) ? { type: "SFX", content: g.sfx } : null;
    else if (speech) {
      const shout = speech.match(/^\s*!!(.+?)!!+\s*$/)?.[1];
      found = { type: shout ? "SCREAM" : "DIALOGUE", content: calm(shout ?? speech) };
    } else if (g.whisper) found = onItsOwn || (fresh && ended(g.whisper)) ? { type: "WHISPER", content: calm(g.whisper) } : null;
    else if (thought) found = onItsOwn || ended(thought) || words(thought) > 4 ? { type: "THOUGHT", content: thought } : null;
    else if (g.narration) found = { type: "NARRATION", content: calm(g.narration) };
    if (!found) continue;
    put("TEXT", calm(text.slice(at, match.index)));
    put(found.type, found.content);
    at = end;
  }
  put("TEXT", calm(text.slice(at)));
  return out;
}

/** A whole post, one list for each paragraph. */
export const parsePost = (content: string): Segment[][] => paragraphs(content).map(letterParagraph).filter((p) => p.length > 0);
/** A whole post as one list. */
export const parseLettering = (content: string): Segment[] => paragraphs(content).flatMap(letterParagraph);
