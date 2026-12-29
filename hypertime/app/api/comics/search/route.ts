import { route } from "@/lib/api";
import { findRuns } from "@/lib/comics/read";
import { getViewer } from "@/lib/viewer";

/** Comics by name, for crossovers, ads and the newsstand. */
export const GET = route(async (req) => ({ runs: await findRuns(await getViewer(), req.nextUrl.searchParams.get("q")?.trim().slice(0, 80) ?? "") }));
