import { readBody } from "@/lib/api";
import { createGroup, groupSchema } from "@/lib/phone/groups";
import { phone } from "@/lib/phone/me";

export const POST = phone(async ({ me, req }) => createGroup(me, await readBody(req, groupSchema)));
