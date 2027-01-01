import type { Fighter } from "../combat-engine";
import { resolveAttack } from "../stats";
import { apart, SCALE, scaleName, startingLeverage } from "./rules";

/** What two sides of different sizes should know before they begin. Safe in the browser. */
export type Entrant = { name: string; scale: number };
export type Mismatch = { big: Entrant; small: Entrant; gap: number };

const biggest = (side: Entrant[]) => [...side].sort((a, b) => b.scale - a.scale)[0];
/** The biggest of one side against the biggest of the other, or null when that is close enough not to matter. */
export function mismatch(a: Entrant[], b: Entrant[]): Mismatch | null {
  const [x, y] = [biggest(a), biggest(b)];
  if (!x || !y || Math.abs(x.scale - y.scale) < SCALE.underdog) return null;
  const [big, small] = x.scale > y.scale ? [x, y] : [y, x];
  return { big, small, gap: big.scale - small.scale };
}

/** The attacks somebody has that count in full against somebody this big, with why. Nobody has spent or prepared anything yet. */
export const toolsAgainst = (from: Fighter, to: Fighter) =>
  from.abilities
    .filter((a) => a.type === "ACTIVE")
    .flatMap((a) => {
      const way = resolveAttack(from, to, a).log.gap?.way;
      return way ? [{ who: from.name, attack: a.name, why: way.how === "equalizer" ? "an equalizer" : way.label }] : [];
    });
export type Tool = ReturnType<typeof toolsAgainst>[number];

/** What the gap means, in two sentences. */
export function mismatchLines({ big, small, gap }: Mismatch): string[] {
  const leverage = startingLeverage(small.scale);
  const spend = leverage > 0 ? ` ${small.name} starts with ${leverage} leverage to spend on getting through.` : "";
  const first = `${big.name} is ${scaleName(big.scale)}, and ${small.name} is ${scaleName(small.scale)}. That makes ${big.name} ${apart(gap)} bigger.`;
  if (gap <= SCALE.one) return [first, `Half of what ${small.name} does gets through, unless it is something ${big.name} is weak to.${spend}`];
  return [first, `${gap > SCALE.two ? "Nothing ordinary reaches them at all" : "A plain hit does nothing to them"}. It takes one of their weaknesses, an equalizer or a turn to prepare.${spend}`];
}
