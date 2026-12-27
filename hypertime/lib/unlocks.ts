import { itemName, piecesAtRank } from "./cards/catalog";
import { abilityLimits } from "./stats";

/** What reaching a rank gives a character, on top of the HP and attack in the ranks table. */
export function unlocksAt(order: number): string[] {
  const [now, before] = [abilityLimits(order), abilityLimits(order - 1)];
  return [
    ...(now.ACTIVE > before.ACTIVE ? [`Room for ${now.ACTIVE} attacks`] : []),
    ...(now.PASSIVE > before.PASSIVE ? [`Room for ${now.PASSIVE} passive abilities`] : []),
    ...piecesAtRank(order).map((p) => `${itemName(p)} for their card`),
  ];
}
/** Everything gained on the way from one rank to a higher one. */
export const unlocksBetween = (from: number, to: number): string[] => Array.from({ length: Math.max(0, to - from) }, (_, i) => unlocksAt(from + i + 1)).flat();
