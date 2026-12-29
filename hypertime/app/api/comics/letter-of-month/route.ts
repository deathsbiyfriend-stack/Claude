import { route } from "@/lib/api";
import { ballot } from "@/lib/comics/read";
import { getViewer } from "@/lib/viewer";

export const GET = route(async () => ballot(await getViewer(), "LETTER"));
