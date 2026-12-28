import { z } from "zod";
import { route } from "@/lib/api";
import { getStream } from "@/lib/timeline/read";
import { KINDS, matches } from "@/lib/timeline/stream";
import { getViewer } from "@/lib/viewer";

const kinds = [...KINDS.map((k) => k.value), "FLASHPOINT"] as const;
const query = z.object({
  /** An era's id, or its number from 1 to 5. */
  era: z.string().max(60).optional(),
  faction: z.string().max(60).optional(),
  character: z.uuid().optional(),
  type: z.string().optional().transform((v) => (v ? v.split(",").filter((k) => (kinds as readonly string[]).includes(k)) : [])),
  q: z.string().trim().max(80).optional().transform((v) => v || undefined),
});

/** The Time Stream, era by era. Only what was approved, and the reader's own events with where they stand. */
export const GET = route(async (req) => {
  const { era, faction, character, type, q } = query.parse(Object.fromEntries(req.nextUrl.searchParams));
  const { eras, events, ...rest } = await getStream(await getViewer(), q);
  const only = era ? (eras.find((e) => e.id === era || String(e.order) === era)?.id ?? "none") : null;
  const found = events.filter((e) => matches(e, { era: only, faction: faction ?? null, character: character ?? null, types: type }));
  return { ...rest, eras: eras.filter((e) => !only || e.id === only).map((e) => ({ ...e, events: found.filter((x) => x.eraId === e.id) })) };
});
