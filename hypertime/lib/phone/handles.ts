/** Handles: @nightwing. Lower-case letters, digits, dots and underscores, starting with a letter. Safe in the browser. */
export const HANDLE = { min: 3, max: 30 } as const;
export const HANDLE_RULE = "Use 3 to 30 letters, digits, dots or underscores, and start with a letter.";

/** Pages of Pulse, which live at the same address as a profile would. */
const PAGES = ["explore", "compose", "notifications"];

/** What somebody typed, the way it is saved, or null when it cannot be a handle. */
export function normalizeHandle(raw: string): string | null {
  const handle = raw.normalize("NFKD").replace(/\p{M}/gu, "").trim().replace(/^@/, "").toLowerCase();
  return /^[a-z][a-z0-9_.]*$/.test(handle) && handle.length >= HANDLE.min && handle.length <= HANDLE.max && !PAGES.includes(handle) ? handle : null;
}

/** The handle a character starts with, from what people call them. Everything a handle cannot hold is left out. */
export function handleFrom(name: string, id: string): string {
  const letters = name.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9_.]+/g, "").replace(/^[^a-z]+/, "").slice(0, HANDLE.max - 3);
  return letters.length >= HANDLE.min && !PAGES.includes(letters) ? letters : `name_${id.replaceAll("-", "").slice(-6)}`;
}
/** nightwing, nightwing_2, nightwing_3 and so on. */
export const withNumber = (handle: string, n: number) => (n === 1 ? handle : `${handle.slice(0, HANDLE.max - `_${n}`.length)}_${n}`);
