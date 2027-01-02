import type { Open } from "./desk";

/** What a link to a map points at: ?who= somebody, ?pin= an address, ?place= a place or ?happening= something going on. */
export function focusOf(query: Record<string, string | string[] | undefined>, places: { id: string; slug: string }[]): Open | null {
  const one = (key: string) => (typeof query[key] === "string" ? (query[key] as string) : undefined);
  if (one("who")) return { kind: "person", id: one("who")! };
  if (one("pin")) return { kind: "pin", id: one("pin")! };
  if (one("happening")) return { kind: "happening", id: one("happening")! };
  const place = places.find((p) => p.slug === one("place"));
  return place ? { kind: "place", id: place.id } : null;
}
