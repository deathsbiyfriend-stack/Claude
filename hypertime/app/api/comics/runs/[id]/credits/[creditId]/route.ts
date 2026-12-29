import { route, uuidOr404 } from "@/lib/api";
import { removeCredit } from "@/lib/comics/inside";
import { requireMember } from "@/lib/viewer";

type At = { params: Promise<{ id: string; creditId: string }> };

export const DELETE = route<At>(async (_req, { params }) => {
  const { id, creditId } = await params;
  return removeCredit(await requireMember(), uuidOr404(id), uuidOr404(creditId));
});
