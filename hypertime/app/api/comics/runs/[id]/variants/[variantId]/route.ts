import { route, uuidOr404 } from "@/lib/api";
import { removeVariant } from "@/lib/comics/covers";
import { requireMember } from "@/lib/viewer";

type At = { params: Promise<{ id: string; variantId: string }> };

export const DELETE = route<At>(async (_req, { params }) => {
  const { id, variantId } = await params;
  return removeVariant(await requireMember(), uuidOr404(id), uuidOr404(variantId));
});
