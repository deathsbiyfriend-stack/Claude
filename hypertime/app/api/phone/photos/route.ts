import { cursor, phone } from "@/lib/phone/me";
import { photos } from "@/lib/phone/pulse";

export const GET = phone(async ({ me, ask }) => photos(me, cursor(ask("before"))));
