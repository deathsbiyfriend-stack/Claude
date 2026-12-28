import { route, uuidOr404 } from "@/lib/api";
import { formChoices } from "@/lib/timeline/read";
import { requireViewer } from "@/lib/viewer";

/** The characters and threads somebody can put in an event. */
export const GET = route(async (req) => {
  const thread = req.nextUrl.searchParams.get("thread");
  return formChoices(await requireViewer(), thread ? uuidOr404(thread) : undefined);
});
