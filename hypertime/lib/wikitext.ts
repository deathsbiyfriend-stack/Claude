/**
 * Turns the wikitext of a DC Database article into Markdown for the Codex.
 *
 * Articles there are one big template: `{{DC Database:Concept Template | Overview = ... }}`.
 * better-wiki can read the infobox but not the prose, so this pulls out the prose fields and
 * converts the markup a reader would miss. Anything it does not know is dropped, because a
 * moderator edits every draft before it is published.
 */

const PROSE_FIELDS: [heading: string | null, names: string[]][] = [
  [null, ["Overview", "Synopsis"]],
  ["History", ["HistoryText", "History"]],
  ["Powers", ["Powers"]],
  ["Abilities", ["Abilities", "OtherAbilities"]],
  ["Weaknesses", ["Weaknesses", "Weakness"]],
  ["Equipment", ["Equipment"]],
  ["Weapons", ["Weapons"]],
  ["Points of interest", ["PointsOfInterest", "Points of Interest"]],
  ["Residents", ["Residents"]],
  ["Notes", ["Notes"]],
  ["Trivia", ["Trivia"]],
];

const MAX_LENGTH = 40_000;

/** Splits on `separator`, ignoring any inside {{ }} or [[ ]]. */
export function splitTopLevel(text: string, separator: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const pair = text.slice(i, i + 2);
    if (pair === "{{" || pair === "[[") { depth++; i++; }
    else if (pair === "}}" || pair === "]]") { depth = Math.max(0, depth - 1); i++; }
    else if (depth === 0 && text[i] === separator) { parts.push(text.slice(start, i)); start = i + 1; }
  }
  parts.push(text.slice(start));
  return parts;
}

/** Fields of the first top-level template, keyed by name. */
export function templateFields(wikitext: string): Record<string, string> {
  const open = wikitext.indexOf("{{");
  if (open === -1) return {};
  let depth = 0;
  let end = wikitext.length;
  for (let i = open; i < wikitext.length - 1; i++) {
    const pair = wikitext.slice(i, i + 2);
    if (pair === "{{") { depth++; i++; }
    else if (pair === "}}") { depth--; i++; if (depth === 0) { end = i - 1; break; } }
  }
  const fields: Record<string, string> = {};
  for (const part of splitTopLevel(wikitext.slice(open + 2, end), "|").slice(1)) {
    const eq = part.indexOf("=");
    if (eq > 0) fields[part.slice(0, eq).trim()] = part.slice(eq + 1).trim();
  }
  return fields;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " ", centerdot: "·", middot: "·", ndash: "–", mdash: "—", hellip: "…", apos: "'", bull: "•" };
export const decodeEntities = (s: string) =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, name) => ENTITIES[name.toLowerCase()] ?? m);

/** "Barry Allen (Prime Earth)" reads better as "Barry Allen" in running text. */
const dropUniverse = (title: string) => title.replace(/\s*\((?:[^()]*\bEarth\b[^()]*|Arrowverse|DCAU|DCEU)\)\s*$/i, "");

function replaceTemplates(text: string): string {
  let previous = "";
  let out = text;
  // Innermost first, so nested templates resolve from the inside out.
  while (out !== previous) {
    previous = out;
    out = out.replace(/\{\{([^{}]*)\}\}/g, (_, body: string) => {
      const [rawName, ...args] = body.split("|").map((x) => x.trim());
      const name = rawName.toLowerCase();
      const positional = args.filter((a) => !/^[\w ]+=/.test(a));
      if (["c", "cl", "g", "s", "a", "dcm", "tve", "film", "title", "wp", "wpl"].includes(name)) return dropUniverse(positional.at(-1) ?? "");
      if (name === "quote" && positional[0]) return `\n> ${positional[0]}${positional[1] ? ` (${positional[1]})` : ""}\n`;
      return "";
    });
  }
  return out;
}

export function toMarkdown(wikitext: string): string {
  let t = wikitext
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<ref[^>]*\/>/gi, "")
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, "")
    .replace(/<gallery[\s\S]*?<\/gallery>/gi, "")
    .replace(/\{\|[\s\S]*?\|\}/g, "")
    .replace(/__[A-Z]+__/g, "");
  t = replaceTemplates(t);

  // Files and categories go first, innermost links first because captions contain links.
  t = t.replace(/\[\[(?:File|Image|Category):(?:[^[\]]|\[\[[^[\]]*\]\])*\]\]/gi, "");
  t = t.replace(/\[\[([^[\]|]+)\|([^[\]]*)\]\]/g, (_, target: string, label: string) => label || dropUniverse(target.trim()));
  t = t.replace(/\[\[([^[\]]+)\]\]/g, (_, target: string) => dropUniverse(target.replace(/^:/, "").trim()));
  t = t.replace(/\[https?:\/\/\S+\s+([^\]]+)\]/g, "$1").replace(/\[https?:\/\/\S+\]/g, "");

  t = t.replace(/<br\s*\/?>/gi, "\n").replace(/<\/?[a-z][^>]*>/gi, "");
  // Lists before emphasis: once '''bold''' is **bold**, a nested "**" bullet looks the same.
  t = t.replace(/^([*#]+)[ \t]*/gm, (_, marks: string) => `${"  ".repeat(marks.length - 1)}- `);
  t = t.replace(/^(={2,6})\s*(.+?)\s*\1\s*$/gm, (_, marks: string, title: string) => `\n${"#".repeat(Math.min(6, Math.max(3, marks.length)))} ${title.replace(/'{2,}/g, "")}\n`);
  t = t.replace(/'''''(.+?)'''''/g, "***$1***").replace(/'''(.+?)'''/g, "**$1**").replace(/''(.+?)''/g, "*$1*").replace(/'{2,}/g, "");
  t = t.replace(/^[:;]+\s*/gm, "");
  t = t.replace(/\[\[|\]\]|\{\{|\}\}/g, ""); // unbalanced markup left in the source
  t = decodeEntities(t).replace(/[ \t]+$/gm, "").replace(/\(\s*\)/g, "").replace(/\n{3,}/g, "\n\n");
  return dropEmptySections(t.trim());
}

/** Removes headings with nothing under them, which is what is left when a section was only pictures. */
function dropEmptySections(markdown: string): string {
  let previous = "";
  let out = markdown;
  while (out !== previous) {
    previous = out;
    out = out.replace(/^(#{1,6}) .*\n+(?=(#{1,6}) )/gm, (whole, marks: string, next: string) => (next.length <= marks.length ? "" : whole));
  }
  return out.replace(/\n*^#{1,6} .*$(?![\s\S])/m, "").trim();
}

export type Article = { summary: string; content: string; truncated: boolean };

export function articleFromWikitext(wikitext: string): Article {
  const fields = templateFields(wikitext);
  const blocks: string[] = [];
  let summary = "";

  if (fields.Quotation) {
    const quote = toMarkdown(fields.Quotation).replace(/\n+/g, " ");
    const speaker = fields.Speaker ? toMarkdown(fields.Speaker) : "";
    if (quote) blocks.push(`> ${quote}${speaker ? `\n>\n> *${speaker}*` : ""}`);
  }
  for (const [heading, names] of PROSE_FIELDS) {
    const raw = names.map((n) => fields[n]).find((v) => v?.trim());
    const body = raw ? toMarkdown(raw) : "";
    if (!body) continue;
    if (!summary) summary = firstParagraph(body);
    blocks.push(heading ? `## ${heading}\n\n${body}` : body);
  }

  let content = blocks.join("\n\n");
  const truncated = content.length > MAX_LENGTH;
  if (truncated) content = content.slice(0, content.lastIndexOf("\n\n", MAX_LENGTH));
  return { summary, content, truncated };
}

function firstParagraph(markdown: string): string {
  const p = markdown.split(/\n{2,}/).find((x) => x.trim() && !/^[#>-]/.test(x.trim())) ?? "";
  const plain = p.replace(/\*+/g, "").replace(/\s+/g, " ").trim();
  if (plain.length <= 320) return plain;
  const cut = plain.slice(0, 320);
  const sentence = cut.lastIndexOf(". ");
  return sentence > 120 ? cut.slice(0, sentence + 1) : `${cut.slice(0, cut.lastIndexOf(" "))}…`;
}

export const redirectTarget = (wikitext: string) => wikitext.match(/^\s*#REDIRECT\s*:?\s*\[\[([^\]|#]+)/i)?.[1].trim() ?? null;
