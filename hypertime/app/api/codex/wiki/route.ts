import { z } from "zod";
import { ApiError, route } from "@/lib/api";
import { importCodexPage, searchCodex } from "@/lib/codex";
import { takeToken } from "@/lib/rate-limit";
import { requireMember } from "@/lib/viewer";

const query = z.union([z.object({ q: z.string().trim().min(2).max(120) }), z.object({ title: z.string().trim().min(1).max(200) })]);

/** Looks things up on the DC Database wiki: `?q=` searches, `?title=` previews one page. */
export const GET = route(async (req) => {
  const viewer = await requireMember();
  if (!takeToken(`wiki:${viewer.id}`, 60, 60_000)) throw new ApiError(429, "That is a lot of searches. Wait a minute and try again.");
  const input = query.parse(Object.fromEntries(req.nextUrl.searchParams));
  if ("q" in input) return { results: await searchCodex(input.q) };
  const draft = await importCodexPage(input.title);
  if (!draft) throw new ApiError(404, "That page has no article to import. If it is a disambiguation page, search for a specific version, such as one ending in (Prime Earth).");
  return { draft };
});
