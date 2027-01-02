import { createHash } from "node:crypto";
import { shapeTypeOf } from "./shapes";
import { WORLDS } from "./worlds";

/** The same place gets the same id wherever the maps are put up, so that one seed can lean on another. */
export function placeId(kind: "world" | "region" | "pin", ...path: string[]) {
  const hash = createHash("md5").update(`atlas:${kind}:${path.join("/")}`).digest("hex");
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-8${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20)}`;
}

/** Which board is about which place, on the forums that still have the boards they began with. */
export const BOARD_PLACES: Record<string, string> = { metropolis: "metropolis", gotham: "gotham-city", "central-city": "central-city", themyscira: "themyscira", atlantis: "atlantis", watchtower: "the-watchtower", oa: "oa", apokolips: "apokolips" };

const text = (value: string | null | undefined) => (value === null || value === undefined ? "NULL" : `'${value.replaceAll("'", "''")}'`);
const rows = (table: string, columns: string[], values: string[][]) => `INSERT INTO "${table}" (${columns.map((c) => `"${c}"`).join(", ")}) VALUES\n${values.map((v) => `  (${v.join(", ")})`).join(",\n")};`;

/** The ten worlds, as the migration puts them up. lib/atlas/worlds.test.ts checks that the two still say the same. */
export function seedSql() {
  const worlds = WORLDS.map((w, i) => [text(placeId("world", w.key)), text(w.key), text(w.name), text(w.about), text(w.parentKey), `${w.width}`, `${w.height}`, `${i}`]);
  const regions = WORLDS.flatMap((w) => w.regions.map((r, i) => [text(placeId("region", w.key, r.slug)), text(placeId("world", w.key)), text(r.slug), text(r.name), text(r.about), text(shapeTypeOf(r.geometry)), text(JSON.stringify(r.geometry)), text(r.color), text(r.opens), `${!!r.hidden}`, "true", `${i}`]));
  const pins = WORLDS.flatMap((w) => w.pins.map((p) => [text(placeId("pin", w.key, p.slug)), text(placeId("world", w.key)), p.region ? text(placeId("region", w.key, p.region)) : "NULL", text(p.name), text(p.about), `${p.at[0]}`, `${p.at[1]}`, text(p.icon), "true", "'APPROVED'", "CURRENT_TIMESTAMP"]));
  return [
    rows("map_worlds", ["id", "key", "name", "about", "parentKey", "width", "height", "order"], worlds),
    rows("map_regions", ["id", "worldId", "slug", "name", "about", "shapeType", "geometry", "color", "opensKey", "isHidden", "isCanon", "order"], regions),
    rows("map_pins", ["id", "worldId", "regionId", "name", "about", "x", "y", "icon", "isCanon", "moderationStatus", "updatedAt"], pins),
    `UPDATE "boards" SET "locationRegionId" = place.id::uuid FROM (VALUES\n${Object.entries(BOARD_PLACES).map(([board, slug]) => `  (${text(board)}, ${text(placeId("region", "earth", slug))})`).join(",\n")}\n) AS place(slug, id) WHERE "boards"."slug" = place.slug;`,
  ].join("\n\n");
}
