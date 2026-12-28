import { uuidOr404 } from "@/lib/api";
import { removeMember } from "@/lib/phone/groups";
import { phone } from "@/lib/phone/me";

export const DELETE = phone<"id" | "accountId">(async ({ me, params }) => removeMember(me, uuidOr404(params.id), uuidOr404(params.accountId)));
