import { createHash, randomBytes } from "node:crypto";

/** A die thrown, and whether it counted. */
export type Die = { value: number; kept: boolean; burst: boolean };
export type Part = { sign: 1 | -1; label: string; dice: Die[] | null; value: number };
export type Roll = { parts: Part[]; total: number; seed: string };

/** A roll that cannot be made. The message is shown to whoever typed it. */
export class BadRoll extends Error {}

const MAX_DICE = 100;
const MAX_BURSTS = 50;
const EXAMPLE = "Try `2d6+3`, `d20 adv`, `4d6kh3` or `3d6!`.";

/** Numbers that follow entirely from the seed, so anyone can roll the same seed again and check. */
function sequence(seed: string) {
  let n = 0;
  return (sides: number) => {
    // Values past the last whole multiple of `sides` are thrown away, which keeps every face equally likely.
    const limit = Math.floor(2 ** 32 / sides) * sides;
    for (;;) {
      const value = createHash("sha256").update(`${seed}:${n++}`).digest().readUInt32BE(0);
      if (value < limit) return (value % sides) + 1;
    }
  };
}

export const newSeed = () => randomBytes(4).toString("hex");

const DICE = /^(\d*)d(\d+|%)(!?)(?:(kh|kl|k)(\d+))?(adv|dis)?$/;

/** `lookup` turns a word such as "strength" into a number. It returns null for a word it does not know. */
export function roll(notation: string, seed: string, lookup: (word: string) => number | null = () => null): Roll {
  const text = notation.toLowerCase().replace(/advantage/g, "adv").replace(/disadv\w*/g, "dis").replace(/\s+/g, "");
  const terms = text.match(/[+-]?[^+-]+/g);
  if (!terms || terms.join("") !== text) throw new BadRoll(`I cannot read that roll. ${EXAMPLE}`);
  if (terms.length > 10) throw new BadRoll("Ten parts is the most I can add up at once.");

  const next = sequence(seed);
  let thrown = 0;
  const parts = terms.map((term): Part => {
    const sign = term[0] === "-" ? -1 : 1;
    const label = term.replace(/^[+-]/, "");
    if (/^\d{1,6}$/.test(label)) return { sign, label, dice: null, value: Number(label) };
    const m = label.match(DICE);
    if (!m) {
      const value = lookup(label);
      if (value === null) throw new BadRoll(`I do not know what “${label.slice(0, 30)}” is. ${EXAMPLE}`);
      return { sign, label, dice: null, value };
    }
    const [, many, faces, burst, keep, kept, edge] = m;
    const sides = faces === "%" ? 100 : Number(faces);
    let count = many === "" ? 1 : Number(many);
    if (sides < 2 || sides > 1000) throw new BadRoll("Dice need between 2 and 1,000 sides.");
    if (edge && (count !== 1 || keep)) throw new BadRoll("Advantage works on a single die, such as `d20 adv`.");
    if (edge) count = 2;
    thrown += count;
    if (count < 1 || thrown > MAX_DICE) throw new BadRoll(`I can throw between 1 and ${MAX_DICE} dice at once.`);

    const dice: Die[] = [];
    let bursts = 0;
    for (let i = 0; i < count; i++) {
      let value = next(sides);
      dice.push({ value, kept: true, burst: false });
      while (burst && value === sides && bursts < MAX_BURSTS) {
        bursts++;
        value = next(sides);
        dice.push({ value, kept: true, burst: true });
      }
    }
    const low = edge === "dis" || keep === "kl";
    const take = edge ? 1 : keep ? Number(kept) : dice.length;
    if (take < 1 || take > dice.length) throw new BadRoll(`You cannot keep ${take} of ${dice.length} dice.`);
    const order = dice.map((d, i) => ({ d, i })).sort((a, b) => (low ? a.d.value - b.d.value : b.d.value - a.d.value) || a.i - b.i);
    for (const { d } of order.slice(take)) d.kept = false;
    return { sign, label, dice, value: dice.reduce((sum, d) => sum + (d.kept ? d.value : 0), 0) };
  });
  return { parts, total: parts.reduce((sum, p) => sum + p.sign * p.value, 0), seed };
}

/** The working, in Discord's own formatting. Dice that did not count are struck out. */
export const showWorking = (r: Roll) =>
  r.parts
    .map((p, i) => {
      const sign = p.sign < 0 ? "− " : i > 0 ? "+ " : "";
      if (!p.dice) return `${sign}${/^\d+$/.test(p.label) ? p.value : `${p.value} (${p.label})`}`;
      const dice = p.dice.map((d) => (d.kept ? `${d.value}${d.burst ? "!" : ""}` : `~~${d.value}~~`)).join(", ");
      return `${sign}${p.label} [${dice}]`;
    })
    .join(" ");
