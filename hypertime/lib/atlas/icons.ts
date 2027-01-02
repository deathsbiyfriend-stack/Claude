/** What an address looks like on the map. The first fifteen are for players, and the others mark places everybody knows. */
export const PIN_ICONS = {
  restaurant: "Restaurant", apartment: "Apartment", "crime-scene": "Crime scene", park: "Park", shop: "Shop", school: "School", office: "Office", hospital: "Hospital", church: "Church", docks: "Docks", warehouse: "Warehouse", mansion: "Mansion", tower: "Tower", bridge: "Bridge", airport: "Airport",
} as const;
export type PinIcon = keyof typeof PIN_ICONS;
export const PIN_ICON_KEYS = Object.keys(PIN_ICONS) as [PinIcon, ...PinIcon[]];
/** Only the staff can use these. Each of them is drawn in components/atlas/pin-icon.tsx. */
export const CANON_ICONS = ["manor", "globe", "hall", "crystal", "titans", "prison", "satellite", "cave", "ferris", "asylum", "police", "alley", "umbrella", "clock", "lab", "palace", "temple", "shield", "anvil", "gate", "star", "vault", "book", "table", "screen", "tube", "key", "bottle", "lantern", "floating", "hive", "wall", "fortress", "omega", "flame"] as const;
export type CanonIcon = (typeof CANON_ICONS)[number];
