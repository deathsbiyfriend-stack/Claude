import { DEFAULT_DESIGN, readDesign, type Design } from "./design";
import { DEFAULT_POST, type PostLook } from "./post-look";

/**
 * A look as a short line of text that people can send each other. It carries colours, pieces and lettering,
 * and leaves out what belongs to one character: their pictures, words and song.
 */
const PERSONAL = ["portrait", "banner", "title", "status", "quote", "song", "showBoost"] as const satisfies (keyof Design)[];
const START = "hyper:";

/** Only what is different from how everything starts, to keep it short. */
const changed = <T extends object>(from: T, start: T, leave: readonly string[]) => Object.fromEntries(Object.entries(from).filter(([key, value]) => !leave.includes(key) && value !== start[key as keyof T]));

export function toCode(design: Design): string {
  const post = changed<PostLook>(design.post, DEFAULT_POST, ["picture"]);
  const kept = { ...changed<Design>(design, DEFAULT_DESIGN, [...PERSONAL, "post"]), ...(Object.keys(post).length > 0 && { post }) };
  return START + btoa(JSON.stringify(kept)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** The same look on another character. Null when the text is not one of these codes. */
export function fromCode(text: string, onto: Design): Design | null {
  const code = text.trim();
  if (!code.startsWith(START) || code.length > 4000) return null;
  try {
    const read: unknown = JSON.parse(atob(code.slice(START.length).replace(/-/g, "+").replace(/_/g, "/")));
    if (!read || typeof read !== "object" || Array.isArray(read)) return null;
    const design = readDesign(read);
    return { ...design, ...Object.fromEntries(PERSONAL.map((key) => [key, onto[key]])), post: "post" in read ? { ...design.post, picture: onto.post.picture } : onto.post } as Design;
  } catch {
    return null;
  }
}
