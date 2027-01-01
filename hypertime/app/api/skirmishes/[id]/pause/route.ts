import { z } from "zod";
import { readBody, route, uuidOr404 } from "@/lib/api";
import { pauseSkirmish } from "@/lib/skirmish/fights";
import { requireMember } from "@/lib/viewer";

type Ctx = RouteContext<"/api/skirmishes/[id]/pause">;

export const POST = route<Ctx>(async (req, { params }) => pauseSkirmish(await requireMember(), uuidOr404((await params).id), (await readBody(req, z.object({ on: z.boolean() }))).on));
