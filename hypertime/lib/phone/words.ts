import { normalizeHandle } from "./handles";

/** Reading what people write on the phone: @handles, #tags and links. Plain text everywhere else. Safe in the browser. */
export const LIMITS = { post: 500, comment: 280, status: 280, message: 2000, name: 40, bio: 160, group: 40, option: 60, reason: 1000, images: 4 } as const;
/** A video from somebody's own phone. Longer ones can be on YouTube. */
export const CLIP = { seconds: 60, bytes: 8 * 1024 * 1024 } as const;
export const GROUP = { min: 3, max: 15 } as const;
export const POLL = { minOptions: 2, maxOptions: 4, minDays: 1, maxDays: 7 } as const;
/** What a message can be answered with, without words. */
export const REACTIONS = ["❤️", "⚡", "😂", "😮", "😢", "👍"] as const;

export type Word = { kind: "text" | "mention" | "tag" | "link"; text: string; to: string };
const FIND = /(https?:\/\/[^\s<>"]+)|(?<![\w@./])@([a-zA-Z][a-zA-Z0-9_.]{2,29})|(?<![\w#&/])#([\p{L}\p{N}_]{2,40})/gu;
/** A full stop after a link or a handle ends the sentence, not the link. */
const TAIL = /[.,!?;:)\]'"’”]+$/;

export function words(text: string): Word[] {
  const out: Word[] = [];
  let last = 0;
  const plain = (to: number) => to > last && out.push({ kind: "text", text: text.slice(last, to), to: "" });
  for (const m of text.matchAll(FIND)) {
    const [, url, handle, tag] = m;
    const full = tag ? m[0] : m[0].replace(url ? TAIL : /[._]+$/, "");
    const word: Word | null = url
      ? { kind: "link", text: full.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""), to: full }
      : tag
        ? // "#1" is a place in a list, not something to follow.
          /^\d+$/.test(tag) ? null : { kind: "tag", text: full, to: tag.toLowerCase() }
        : normalizeHandle(full) && handle
          ? { kind: "mention", text: full, to: normalizeHandle(full)! }
          : null;
    if (!word) continue;
    plain(m.index);
    out.push(word);
    last = m.index + full.length;
  }
  plain(text.length);
  return out;
}

const all = (text: string, kind: Word["kind"], most: number) => [...new Set(words(text).filter((w) => w.kind === kind).map((w) => w.to))].slice(0, most);
export const mentionsIn = (text: string) => all(text, "mention", 15);
export const tagsIn = (text: string) => all(text, "tag", 10);

/** "Nightwing is typing", "Nightwing and Starfire are typing", "3 people are typing" */
export function typingLine(names: string[]) {
  if (names.length === 0) return null;
  if (names.length === 1) return `${names[0]} is typing`;
  return names.length === 2 ? `${names[0]} and ${names[1]} are typing` : `${names.length} people are typing`;
}
/** What a group without a name is called. */
export const groupName = (name: string | null, others: string[]) => name || (others.length === 0 ? "Just you" : others.length <= 3 ? others.join(", ") : `${others.slice(0, 2).join(", ")} and ${others.length - 2} more`);

/** Cuts a long text at a word, for a preview. */
export const cut = (text: string, most: number) => {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length <= most ? line : `${line.slice(0, most).replace(/\s+\S*$/, "")}…`;
};
