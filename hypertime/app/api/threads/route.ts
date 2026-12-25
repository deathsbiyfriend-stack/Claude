import { z } from "zod";
import { readBody, route } from "@/lib/api";
import { BOARD_SLUGS } from "@/lib/boards";
import { createThread, listThreads } from "@/lib/forum";
import { threadSchema } from "@/lib/schemas";
import { getViewer, requireViewer } from "@/lib/viewer";

const query = z.object({ category: z.enum(BOARD_SLUGS).optional(), page: z.coerce.number().int().min(1).max(10_000).default(1) });

export const GET = route(async (req) => {
  const { category, page } = query.parse(Object.fromEntries(req.nextUrl.searchParams));
  const result = await listThreads(await getViewer(), { category, page });
  return { ...result, threads: result.threads.map(({ posts, _count, encounters, ...t }) => ({ ...t, replies: _count.posts, status: posts[0]?.moderationStatus, speaker: posts[0]?.character ?? null, fighting: encounters.length > 0 })) };
});

export const POST = route(async (req) => createThread(await requireViewer(), await readBody(req, threadSchema)));
