import { z } from "zod";
import { readBody, route, uuidOr404 } from "@/lib/api";
import { giveTrophy, takeTrophy } from "@/lib/cards/trophies";
import { requireAdmin } from "@/lib/viewer";

type Context = RouteContext<"/api/admin/users/[id]/trophies">;
const schema = z.object({ sku: z.string().max(80) });

export const POST = route<Context>(async (req, { params }) => {
  const viewer = await requireAdmin();
  await giveTrophy(viewer, uuidOr404((await params).id), (await readBody(req, schema)).sku);
});

export const DELETE = route<Context>(async (req, { params }) => {
  const viewer = await requireAdmin();
  await takeTrophy(viewer, uuidOr404((await params).id), (await readBody(req, schema)).sku);
});
