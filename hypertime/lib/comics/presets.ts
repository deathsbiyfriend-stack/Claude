import type { Prisma } from "../../generated/prisma/client";
import { PRESETS, readInterior, type Dress, type Interior } from "./interior";

/** The house styles as they go into the database. The upgrade that brought comics put the same six rows there. */
export const presetRows = PRESETS.map((p, order) => ({ key: p.key, name: p.name, order, config: { about: p.about, interior: p.config, dress: p.dress } })) satisfies Prisma.ComicInteriorPresetCreateManyInput[];

export type Preset = { key: string; name: string; about: string; interior: Interior; dress: Partial<Dress> };
export function readPreset(row: { key: string; name: string; config: unknown }): Preset {
  const config = (row.config ?? {}) as { about?: string; interior?: unknown; dress?: Partial<Dress> };
  return { key: row.key, name: row.name, about: config.about ?? "", interior: readInterior(config.interior), dress: config.dress ?? {} };
}
