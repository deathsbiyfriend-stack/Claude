import { phone } from "@/lib/phone/me";
import { readAllNotes } from "@/lib/phone/notes";

export const POST = phone(async ({ me }) => void (await readAllNotes(me)));
