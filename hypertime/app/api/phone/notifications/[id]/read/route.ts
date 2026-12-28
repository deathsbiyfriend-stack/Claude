import { uuidOr404 } from "@/lib/api";
import { phone } from "@/lib/phone/me";
import { readNote } from "@/lib/phone/notes";

export const POST = phone<"id">(async ({ me, params }) => readNote(me, uuidOr404(params.id)));
