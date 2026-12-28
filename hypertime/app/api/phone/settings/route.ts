import { readBody } from "@/lib/api";
import { accountPatch, changeAccount } from "@/lib/phone/accounts";
import { phone } from "@/lib/phone/me";

export const PATCH = phone(async ({ me, req }) => ({ account: await changeAccount(me, await readBody(req, accountPatch)) }));
