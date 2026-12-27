import { route } from "@/lib/api";
import { fontShelf } from "@/lib/font-shop";
import { requireViewer } from "@/lib/viewer";

/** Asked for when somebody opens the font menu, so that pages do not have to carry it around. */
export const GET = route(async () => fontShelf((await requireViewer()).id));
