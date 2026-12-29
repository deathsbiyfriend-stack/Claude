import { route } from "@/lib/api";
import { confirmAdult } from "@/lib/comics/access";
import { requireViewer } from "@/lib/viewer";

/** "I am 18 or older." Asked once, before the first comic that is for adults only. */
export const POST = route(async () => confirmAdult(await requireViewer()));
