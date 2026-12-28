import { z } from "zod";
import { readBody, route } from "@/lib/api";
import { pickUp } from "@/lib/phone/accounts";
import { requireViewer } from "@/lib/viewer";

/** Which phone somebody picks up next time, or null to put them all down. */
export const PATCH = route(async (req) => pickUp(await requireViewer(), (await readBody(req, z.object({ accountId: z.uuid().nullable() }))).accountId));
