import { directory } from "../lib/atlas/directory";
import { addPin } from "../lib/atlas/pins";
import { addIncident } from "../lib/atlas/places";
import { setPresence } from "../lib/atlas/presence";
import { db } from "../lib/db";
import type { Viewer } from "../lib/roles";

type Person = { viewer: Viewer; characterId: string };

/** Everybody somewhere: at home, at work, and two of them on the way. */
export async function demoAtlas({ bruce, clark, diana, arthur, barry, hal, john }: Record<"bruce" | "clark" | "diana" | "arthur" | "barry" | "hal" | "john", Person>, mod: Viewer) {
  const dir = await directory();
  const place = (world: string, slug: string) => dir.world.get(world)!.places.find((p) => p.slug === slug)!.id;
  const pin = async (name: string) => (await db.mapPin.findFirstOrThrow({ where: { name, isCanon: true, world: { key: "gotham" } }, select: { id: true } })).id;
  const at = (who: Person, input: Parameters<typeof setPresence>[2]) => setPresence(who.viewer, who.characterId, input);

  await at(bruce, { mode: "CURRENT", regionId: place("gotham", "midtown"), pinId: await pin("GCPD Headquarters"), homeRegionId: place("gotham", "uptown"), homePinId: await pin("Wayne Manor") });
  await at(clark, { mode: "CURRENT", regionId: place("metropolis", "new-troy"), homeRegionId: place("earth", "smallville") });
  await at(barry, { mode: "HOME", homeRegionId: place("earth", "central-city") });
  await at(arthur, { mode: "HOME", homeRegionId: place("atlantis", "the-royal-palace") });
  await at(john, { mode: "CURRENT", regionId: place("oa", "the-hall-of-lanterns") });
  await at(diana, { mode: "IN_TRANSIT", regionId: place("earth", "themyscira"), toRegionId: place("earth", "the-watchtower"), homeRegionId: place("themyscira", "the-palace") });
  await at(hal, { mode: "IN_TRANSIT", regionId: place("earth", "coast-city"), toRegionId: place("oa", "the-hall-of-lanterns"), homeRegionId: place("earth", "coast-city") });

  await addPin(mod, "gotham", { name: "The All-Night Diner", about: "Coffee until the sun comes up, and a booth in the back that is always taken.", icon: "restaurant", color: "#ff7a6b", x: 690, y: 980 });
  await addIncident(mod, { regionId: place("gotham", "the-narrows"), title: "Blackout in the Narrows", about: "Every light on the island went out at 2:14, and the generators with them.", kind: "CUSTOM", days: 30 });
}
