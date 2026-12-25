import { z } from "zod";
import { ApiError, readBody, route } from "@/lib/api";
import { importCodexPage, saveDraft } from "@/lib/codex";
import { queueChanged } from "@/lib/notify";
import { requireMod } from "@/lib/viewer";

export const POST = route(async (req) => {
  const viewer = await requireMod();
  const { title } = await readBody(req, z.object({ title: z.string().trim().min(1).max(200) }));
  // Fetched again here so the saved draft is what the wiki says, not what the browser sent.
  const draft = await importCodexPage(title);
  if (!draft) throw new ApiError(404, "That page has no article to import.");
  const entry = await saveDraft(draft, viewer.id);
  queueChanged();
  return { id: entry.id, title: entry.title };
});
