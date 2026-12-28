import { uuidOr404 } from "@/lib/api";
import { phone } from "@/lib/phone/me";
import { dropNote } from "@/lib/phone/notes";

export const DELETE = phone<"id">(async ({ me, params }) => void (await dropNote(me, uuidOr404(params.id))));
