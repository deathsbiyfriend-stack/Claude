/** Turns forum writing into something that reads well in a Discord message. */
import type { StatBlock } from "../attributes";
import { ATTRIBUTE_KEYS } from "../attributes";

export const clip = (text: string, max: number) => {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  // Never ends on half of an emoji.
  return `${(space > max * 0.7 ? cut.slice(0, space) : cut).replace(/[\uD800-\uDBFF]$/, "").trimEnd()}…`;
};

/** As many whole lines as fit. Cutting one in half would break its link. */
export function stack(lines: string[], max = 4000, gap = "\n") {
  const kept: string[] = [];
  let used = 0;
  for (const line of lines) {
    if ((used += line.length + gap.length) > max - 20) return `${kept.join(gap)}${gap}…and ${lines.length - kept.length} more`;
    kept.push(line);
  }
  return kept.join(gap);
}

/** A name or title typed by a player, with nothing in it that Discord would treat as formatting. */
export const plain = (text: string) => text.replace(/\s+/g, " ").replace(/([\\*_~`|>[\]()#])/g, "\\$1");

const absolute = (href: string, site: string) => (href.startsWith("/") ? site + href : href);

/** The forum's own marks and its pictures have no meaning on Discord. Everything else is Markdown there too. */
export const toDiscord = (content: string, site: string) =>
  content
    .replace(/\[color=[^\]]*\]|\[\/color\]/gi, "")
    .replace(/\[u\]([\s\S]*?)\[\/u\]/gi, "__$1__")
    .replace(/!\[([^\]]*)\]\(([^)\s]+)[^)]*\)/g, (_, alt: string, href: string) => `[${alt ? `Picture: ${alt}` : "Picture"}](${absolute(href, site)})`)
    .replace(/\]\((\/[^)\s]*)\)/g, (_, href: string) => `](${site}${href})`)
    .replace(/\n{3,}/g, "\n\n")
    .trim();

/** The first picture in a post, if it is one kept on the forum. */
export const firstPicture = (content: string, site: string) => {
  const href = content.match(/!\[[^\]]*\]\((\/(?:api\/files|art)\/[\w./-]+)/)?.[1];
  return href ? site + href : null;
};

/** One or two plain sentences, for a card. */
export const excerpt = (content: string, max = 260) =>
  clip(
    content
      .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/\[\/?(?:u|color)(?:=[^\]]*)?\]/gi, "")
      .replace(/^\s*(?:#{1,6}|>|[-*+]|\d+[.)])\s+/gm, "")
      .replace(/[*_~`|\\]/g, "")
      .replace(/\s+/g, " ")
      .trim(),
    max,
  );

export const bar = (value: number, max: number, width = 10) => {
  const full = max <= 0 ? 0 : Math.min(width, Math.max(value > 0 ? 1 : 0, Math.round((value / max) * width)));
  return "▰".repeat(full) + "▱".repeat(width - full);
};

const SHORT = { strength: "STR", speed: "SPD", intelligence: "INT", durability: "DUR", energy: "ENG", combat: "COM" } as const;

export function statBars(stats: StatBlock) {
  const top = Math.max(40, ...ATTRIBUTE_KEYS.map((k) => stats[k]));
  return `\`\`\`\n${ATTRIBUTE_KEYS.map((k) => `${SHORT[k]} ${bar(stats[k], top)} ${stats[k]}`).join("\n")}\n\`\`\``;
}

/** "str" and "strength" both name the same attribute. */
export const attributeNamed = (word: string) => ATTRIBUTE_KEYS.find((k) => k === word || SHORT[k].toLowerCase() === word) ?? null;

export const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en")} ${n === 1 ? one : many}`;
