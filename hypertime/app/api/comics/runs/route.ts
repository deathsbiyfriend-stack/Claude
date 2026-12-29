import { readBody, route } from "@/lib/api";
import { firstPrint } from "@/lib/comics/print";
import { LIVE, RATINGS, RUN_TYPES } from "@/lib/comics/kinds";
import { listRuns, SORTS } from "@/lib/comics/read";
import { createRun } from "@/lib/comics/runs";
import { newRunSchema } from "@/lib/comics/schemas";
import { getViewer, requireMember } from "@/lib/viewer";

const one = <T extends string>(all: readonly T[], value: string | null) => all.find((v) => v === value);
export const GET = route(async (req) => {
  const q = req.nextUrl.searchParams;
  const keys = <T extends object>(o: T) => Object.keys(o) as (keyof T & string)[];
  return listRuns(await getViewer(), {
    status: one(LIVE, q.get("status")),
    type: one(keys(RUN_TYPES), q.get("type")),
    rating: one(keys(RATINGS), q.get("rating")),
    sort: one(keys(SORTS), q.get("sort")),
    faction: q.get("faction") || undefined,
    genre: q.get("genre") || undefined,
    series: q.get("series") || undefined,
    q: q.get("q")?.slice(0, 80) || undefined,
    page: Number(q.get("page")) || 1,
  });
});
export const POST = route(async (req) => {
  const { id, coverId } = await createRun(await requireMember(), await readBody(req, newRunSchema));
  await firstPrint(coverId);
  return { id };
});
