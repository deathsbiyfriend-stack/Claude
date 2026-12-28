import { phone } from "@/lib/phone/me";
import { contacts } from "@/lib/phone/pulse";

export const GET = phone(async ({ me, ask }) => ({ people: await contacts(me, (ask("q") ?? "").slice(0, 80)) }));
