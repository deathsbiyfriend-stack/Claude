import { ApiError, readBody, route } from "@/lib/api";
import { askCodex } from "@/lib/oracle";
import { takeToken } from "@/lib/rate-limit";
import { askSchema } from "@/lib/schemas";
import { requireViewer } from "@/lib/viewer";

export const POST = route(async (req) => {
  const viewer = await requireViewer();
  const { question } = await readBody(req, askSchema);
  // Each question is a paid API call, so keep one player from running up the bill.
  if (!takeToken(`ask:${viewer.id}`, 15, 60 * 60_000)) throw new ApiError(429, "You have asked 15 questions this hour. Come back in a little while.");
  return askCodex(question);
});
