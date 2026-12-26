import { z } from "zod";
import { readBody, route } from "@/lib/api";
import { createThread, listThreads } from "@/lib/forum";
import { threadSchema } from "@/lib/schemas";
import { checkSong } from "@/lib/song-check";
import { getViewer, requireMember } from "@/lib/viewer";

const query = z.object({ category: z.string().max(80).optional(), page: z.coerce.number().int().min(1).max(10_000).default(1) });

export const GET = route(async (req) => {
  const { category, page } = query.parse(Object.fromEntries(req.nextUrl.searchParams));
  const result = await listThreads(await getViewer(), { category, page });
  return { ...result, threads: result.threads.map(({ posts, _count, encounters, ...t }) => ({ ...t, replies: _count.posts, status: posts[0]?.moderationStatus, speaker: posts[0]?.character ?? null, fighting: encounters.length > 0 })) };
});

export const POST = route(async (req) => {
  const viewer = await requireMember();
  const input = await readBody(req, threadSchema);
  await checkSong(input.themeSongUrl);
  return createThread(viewer, input);
});
