import { route } from "@/lib/api";
import { firstAppearances } from "@/lib/comics/read";
import { getViewer } from "@/lib/viewer";

export const GET = route(async (req) => {
  const q = req.nextUrl.searchParams;
  return firstAppearances(await getViewer(), { q: q.get("q")?.slice(0, 80) || undefined, sort: (["newest", "oldest", "name"] as const).find((s) => s === q.get("sort")), page: Math.max(1, Number(q.get("page")) || 1) });
});
