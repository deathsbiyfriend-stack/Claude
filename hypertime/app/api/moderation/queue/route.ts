import { route } from "@/lib/api";
import { comicQueue } from "@/lib/comics/desk";
import { getQueue } from "@/lib/moderation-queue";
import { requireMod } from "@/lib/viewer";

export const GET = route(async () => {
  const viewer = await requireMod();
  const [queue, comics] = await Promise.all([getQueue(), comicQueue(50, viewer)]);
  return { ...queue, comics };
});
