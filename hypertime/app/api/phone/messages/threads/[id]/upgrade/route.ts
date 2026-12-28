import { readBody, uuidOr404 } from "@/lib/api";
import { membersSchema, upgradeChat } from "@/lib/phone/groups";
import { phone } from "@/lib/phone/me";

export const PATCH = phone<"id">(async ({ me, req, params }) => upgradeChat(me, uuidOr404(params.id), (await readBody(req, membersSchema)).participantHandles));
