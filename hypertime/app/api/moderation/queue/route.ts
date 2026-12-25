import { route } from "@/lib/api";
import { getQueue } from "@/lib/moderation-queue";
import { requireMod } from "@/lib/viewer";

export const GET = route(async () => {
  await requireMod();
  return getQueue();
});
