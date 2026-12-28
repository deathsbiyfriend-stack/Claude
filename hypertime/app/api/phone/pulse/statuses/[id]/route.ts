import { uuidOr404 } from "@/lib/api";
import { phone } from "@/lib/phone/me";
import { deleteStatus, viewStatus } from "@/lib/phone/statuses";

/** Looking at a status counts as having seen it. */
export const GET = phone<"id">(async ({ me, params }) => ({ status: await viewStatus(me, uuidOr404(params.id)) }));
export const DELETE = phone<"id">(async ({ me, params }) => deleteStatus(me, uuidOr404(params.id)));
