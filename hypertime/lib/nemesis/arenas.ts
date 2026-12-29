import { ApiError } from "../api";
import { db } from "../db";
import { nameKey } from "../names";
import { readEffects, type Arena, type ArenaEffect } from "./arena";

const toArena = (row: { key: string; name: string; about: string; effects: unknown }): Arena => ({ key: row.key, name: row.name, about: row.about, effects: readEffects(row.effects) });

/** The places a new fight can happen in. */
export const openArenas = async () => (await db.bossArena.findMany({ where: { hidden: false }, orderBy: { createdAt: "asc" } })).map(toArena);
export const allArenas = async () => (await db.bossArena.findMany()).map(toArena);
export const arenaBy = async (key: string | null) => {
  const row = key && (await db.bossArena.findUnique({ where: { key } }));
  return row ? toArena(row) : null;
};
/** All of them, for the staff, with how many threat files use each. */
export async function arenaDesk() {
  const [rows, files] = await Promise.all([db.bossArena.findMany({ orderBy: { createdAt: "asc" } }), db.threatFile.findMany({ select: { file: true } })]);
  return rows.map((row) => ({ ...toArena(row), hidden: row.hidden, used: files.filter((f) => (f.file as { arena?: string } | null)?.arena === row.key).length }));
}
export type ArenaRow = Awaited<ReturnType<typeof arenaDesk>>[number];

type ArenaInput = { name: string; about: string; effects: ArenaEffect[]; hidden: boolean };
const checked = (input: ArenaInput) => {
  const effects = readEffects(input.effects);
  if (effects.length !== input.effects.length) throw new ApiError(422, "One of those effects is not possible.", { effects: "Check the numbers." });
  return { name: input.name, about: input.about, effects, hidden: input.hidden };
};
const sameName = async (name: string, except?: string) => {
  if (await db.bossArena.findFirst({ where: { name: { equals: name, mode: "insensitive" }, key: except ? { not: except } : undefined } })) throw new ApiError(409, `There already is an arena called ${name}.`, { name: "This name is taken." });
};
export async function addArena(input: ArenaInput) {
  const data = checked(input);
  await sameName(input.name);
  const base = nameKey(input.name).slice(0, 40) || "arena";
  let key = base;
  for (let n = 2; await db.bossArena.findUnique({ where: { key } }); n++) key = `${base}${n}`;
  await db.bossArena.create({ data: { key, ...data } });
  return { key };
}
/** Fights that are open already keep the arena as it was. */
export async function changeArena(key: string, input: ArenaInput) {
  const data = checked(input);
  await sameName(input.name, key);
  await db.bossArena.update({ where: { key }, data });
}
