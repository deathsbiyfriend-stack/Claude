import { route, uuidOr404 } from "@/lib/api";
import { removeTradeEntry } from "@/lib/comics/orders";
import { requireMember } from "@/lib/viewer";

type At = { params: Promise<{ id: string; entryId: string }> };

export const DELETE = route<At>(async (_req, { params }) => {
  const { id, entryId } = await params;
  return removeTradeEntry(await requireMember(), uuidOr404(id), uuidOr404(entryId));
});
