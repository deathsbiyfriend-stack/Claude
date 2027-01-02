import { notFound, redirect } from "next/navigation";
import { atlasView, mapOfPerson } from "@/lib/atlas/view";
import { WORLDS } from "@/lib/atlas/worlds";
import { getViewer } from "@/lib/viewer";
import { Atlas } from "./atlas";
import { focusOf } from "./open";

const UUID = /^[0-9a-f-]{36}$/;
/** One map as a page. A link to somebody opens the map they are on now, not the one they were on when it was sent. */
export async function AtlasPage({ world, query }: { world: string; query: Record<string, string | string[] | undefined> }) {
  const who = typeof query.who === "string" && UUID.test(query.who) ? query.who : null;
  const there = who ? await mapOfPerson(who) : null;
  if (there && there !== world && query.here === undefined) redirect(`/maps/${there}?who=${who}`);
  const view = await atlasView(world, await getViewer());
  if (!view) notFound();
  const plan = WORLDS.find((w) => w.key === world);
  return <Atlas key={world} view={view} focus={focusOf({ ...query, who: who ?? undefined }, view.world.places)} start={plan?.start} frame={plan?.frame} endless={plan?.art.haze} loose={plan?.loose ?? [view.world.width / 2, view.world.height / 2]} />;
}
