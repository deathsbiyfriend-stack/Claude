import { phone } from "@/lib/phone/me";
import { statusStrip } from "@/lib/phone/statuses";

export const GET = phone(async ({ me }) => ({ reels: await statusStrip(me) }));
