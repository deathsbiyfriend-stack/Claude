import { phone } from "@/lib/phone/me";
import { profile } from "@/lib/phone/pulse";

export const GET = phone<"handle">(async ({ me, params }) => ({ profile: await profile(me, params.handle) }));
