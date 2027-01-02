import type { Art } from "./drawing";
import type { Box, Geometry, Spot } from "./shapes";

/** One world as it is first put up. Afterwards its places live in the database, where moderators can change them. */
export type WorldPlan = {
  key: string;
  name: string;
  about: string;
  parentKey: string | null;
  width: number;
  height: number;
  regions: PlacePlan[];
  pins: PinPlan[];
  art: Art;
  /** Where the map opens on a small screen, and how much of it is then to be seen. */
  start?: { at: Spot; across: number };
  /** What there is to see from farthest away, if that is not simply the map. */
  frame?: Box;
  /** Where somebody stands who is only said to be somewhere in here. */
  loose?: Spot;
};
export type PlacePlan = { slug: string; name: string; about: string; geometry: Geometry; color: string; /** The world behind it. */ opens?: string; hidden?: boolean };
export type PinPlan = { slug: string; name: string; about: string; at: Spot; icon: string; region: string | null };
