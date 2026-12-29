import { z } from "zod";
import { readBody, route, uuidOr404 } from "@/lib/api";
import { watch } from "@/lib/nemesis/fights";
import { requireMember } from "@/lib/viewer";

type Ctx = RouteContext<"/api/nemesis/fights/[id]/watch">;

export const POST = route<Ctx>(async (req, { params }) => watch(await requireMember(), uuidOr404((await params).id), (await readBody(req, z.object({ on: z.boolean() }))).on));
