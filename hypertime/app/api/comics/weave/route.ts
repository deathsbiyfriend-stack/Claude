import { route } from "@/lib/api";
import { getWeave } from "@/lib/comics/weave";
import { getViewer } from "@/lib/viewer";

export const GET = route(async () => getWeave(await getViewer()));
