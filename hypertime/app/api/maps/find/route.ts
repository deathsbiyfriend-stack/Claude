import { route } from "@/lib/api";
import { findAnyone } from "@/lib/atlas/view";

/** Somebody by name, on whichever map they are. */
export const GET = route(async (req) => ({ people: await findAnyone((new URL(req.url).searchParams.get("q") ?? "").slice(0, 60)) }));
