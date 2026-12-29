import { GENRES, RATINGS, RUN_TYPES, type Rating, type RunStatus, type RunType } from "./kinds";
import { SORTS, type RackFilters, type Sort } from "./read";

type Query = Record<string, string | string[] | undefined>;
const LIVE = ["CANON", "ONGOING", "COMPLETED", "HIATUS", "CANCELLED"];

/** What the address of the rack asks for. Anything it does not know is left out. */
export function askedFor(query: Query): RackFilters {
  const one = (key: string) => (typeof query[key] === "string" ? (query[key] as string).trim().slice(0, 80) || undefined : undefined);
  const known = <T extends string>(key: string, ok: (v: string) => boolean) => {
    const v = one(key);
    return v && ok(v) ? (v as T) : undefined;
  };
  return {
    q: one("q"),
    series: one("series"),
    faction: known("faction", (v) => /^[a-z0-9-]+$/.test(v)),
    status: known<RunStatus>("status", (v) => LIVE.includes(v)),
    type: known<RunType>("type", (v) => Object.hasOwn(RUN_TYPES, v)),
    rating: known<Rating>("rating", (v) => Object.hasOwn(RATINGS, v)),
    genre: known("genre", (v) => (GENRES as readonly string[]).includes(v)),
    sort: known<Sort>("sort", (v) => Object.hasOwn(SORTS, v)),
    page: Math.min(500, Math.max(1, Math.trunc(Number(one("page"))) || 1)),
  };
}
export function toQuery(f: RackFilters, page = 1) {
  const q = new URLSearchParams(Object.entries(f).filter((e): e is [string, string] => typeof e[1] === "string"));
  if (page > 1) q.set("page", String(page));
  return q.size > 0 ? `?${q}` : "";
}
