import { readBody, route, uuidOr404 } from "@/lib/api";
import { joinFight, leaveLobby } from "@/lib/nemesis/fights";
import { joinSchema } from "@/lib/nemesis/schemas";
import { requireMember } from "@/lib/viewer";

type Ctx = RouteContext<"/api/nemesis/fights/[id]/join">;

export const POST = route<Ctx>(async (req, { params }) => joinFight(await requireMember(), uuidOr404((await params).id), (await readBody(req, joinSchema)).characterId));
/** Turns an invitation down, takes a question back, or gives up a place before it begins. */
export const DELETE = route<Ctx>(async (_, { params }) => leaveLobby(await requireMember(), uuidOr404((await params).id)));
