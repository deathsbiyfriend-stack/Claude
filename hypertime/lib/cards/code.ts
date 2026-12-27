import { DEFAULT_DESIGN, readDesign, type Design } from "./design";

/**
 * A look as a short line of text that people can send each other. It carries colours, pieces and lettering,
 * and leaves out what belongs to one character: their pictures, words and song.
 */
const PERSONAL = ["portrait", "banner", "title", "status", "quote", "song"] as const satisfies (keyof Design)[];
const START = "hyper:";

export function toCode(design: Design): string {
  const kept = Object.entries(design).filter(([key, value]) => !(PERSONAL as readonly string[]).includes(key) && value !== DEFAULT_DESIGN[key as keyof Design]);
  return START + btoa(JSON.stringify(Object.fromEntries(kept))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** The same look on another character. Null when the text is not one of these codes. */
export function fromCode(text: string, onto: Design): Design | null {
  const code = text.trim();
  if (!code.startsWith(START) || code.length > 2000) return null;
  try {
    const read: unknown = JSON.parse(atob(code.slice(START.length).replace(/-/g, "+").replace(/_/g, "/")));
    if (!read || typeof read !== "object" || Array.isArray(read)) return null;
    return { ...readDesign(read), ...Object.fromEntries(PERSONAL.map((key) => [key, onto[key]])) } as Design;
  } catch {
    return null;
  }
}
