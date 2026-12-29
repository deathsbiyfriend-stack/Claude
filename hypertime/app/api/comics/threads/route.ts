import { route } from "@/lib/api";
import { threadsToAdapt } from "@/lib/comics/read";
import { requireMember } from "@/lib/viewer";

/** Threads of theirs that could become an issue. */
export const GET = route(async (req) => ({ threads: await threadsToAdapt(await requireMember(), req.nextUrl.searchParams.get("q")?.trim().slice(0, 80) || undefined) }));
