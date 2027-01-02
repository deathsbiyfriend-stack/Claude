import { route } from "@/lib/api";
import { directory } from "@/lib/atlas/directory";
import { worldList } from "@/lib/atlas/view";

export const GET = route(async () => ({ worlds: worldList(await directory()) }));
