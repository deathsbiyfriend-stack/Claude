import { readBody, uuidOr404 } from "@/lib/api";
import { addMembers, membersSchema } from "@/lib/phone/groups";
import { phone } from "@/lib/phone/me";

export const POST = phone<"id">(async ({ me, req, params }) => addMembers(me, uuidOr404(params.id), (await readBody(req, membersSchema)).participantHandles));
