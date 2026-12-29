import { route } from "@/lib/api";
import { findIssues } from "@/lib/comics/read";
import { requireMember } from "@/lib/viewer";

/** Issues to put in a reading order, or with ?mine=1 in a book. */
export const GET = route(async (req) => ({ issues: await findIssues(await requireMember(), req.nextUrl.searchParams.get("q")?.trim().slice(0, 80) ?? "", { mine: !!req.nextUrl.searchParams.get("mine") }) }));
