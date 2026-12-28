import { cursor, phone } from "@/lib/phone/me";
import { listNotes } from "@/lib/phone/notes";

export const GET = phone(async ({ me, ask }) => listNotes(me, cursor(ask("before"))));
