import { z } from "zod";
import { ApiError, readBody, route } from "@/lib/api";
import { createThread, listThreads } from "@/lib/forum";
import { takeToken } from "@/lib/rate-limit";
import { threadSchema } from "@/lib/schemas";
import { checkSong } from "@/lib/song-check";
import { placeThread } from "@/lib/timeline/events";
import { getViewer, requireMember } from "@/lib/viewer";

const query = z.object({ category: z.string().max(80).optional(), page: z.coerce.number().int().min(1).max(10_000).default(1) });

export const GET = route(async (req) => {
  const { category, page } = query.parse(Object.fromEntries(req.nextUrl.searchParams));
  const result = await listThreads(await getViewer(), { category, page });
  return { ...result, threads: result.threads.map(({ posts, _count, encounters, ...t }) => ({ ...t, replies: _count.posts, status: posts[0]?.moderationStatus, speaker: posts[0]?.character ?? null, fighting: encounters.some((e) => e.status === "ACTIVE") })) };
});

export const POST = route(async (req) => {
  const viewer = await requireMember();
  const { timeline, ...input } = await readBody(req, threadSchema);
  await checkSong(input.themeSongUrl);
  // Shared with replies, so that nobody can fill the boards in a minute.
  if (!takeToken(`post:${viewer.id}`, 20, 5 * 60_000)) throw new ApiError(429, "You are posting very quickly. Take a breath and try again in a few minutes.");
  const made = await createThread(viewer, input);
  // The thread is up whatever happens here, so a place that is gone by now only costs them the event.
  const event = timeline && (await placeThread(viewer, { id: made.id, title: input.title, content: input.content, characterId: input.characterId ?? null }, timeline).catch((e) => ({ problem: e instanceof ApiError ? e.message : "The event could not be added. Add it from the Time Stream instead." })));
  return { ...made, event };
});
