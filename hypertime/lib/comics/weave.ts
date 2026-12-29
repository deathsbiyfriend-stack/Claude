import { db } from "../db";
import { calledBy } from "../cards/view";
import type { Viewer } from "../roles";
import { isAdult } from "./access";
import { openCover } from "./covers";
import { crossovers, IN_PRINT, type Rating, type RunType } from "./kinds";

/** How the comics hang together: who is in both, where their histories meet, which team they share, and which say that they cross over. Worked out, never stored. */
export type WeaveNode = { id: string; title: string; type: RunType; rating: Rating; faction: string | null; series: string | null; cover: string | null; issues: number; cast: string[]; eras: string[] };
export type WeaveEdge = { a: string; b: string; cast: string[]; events: string[]; faction: boolean; crossover: boolean; weight: number };
export type Weave = { nodes: WeaveNode[]; edges: WeaveEdge[]; people: { id: string; name: string }[]; eras: { id: string; name: string }[]; factions: { slug: string; name: string; color: string }[]; /** How many comics did not fit. */ left: number };

const MOST = 120;
const KEEP = 15 * 60_000;
let kept: { at: number; weave: Promise<Weave> } | null = null;

export async function buildWeave(): Promise<Weave> {
  const where = { status: { in: [...IN_PRINT] }, deletedAt: null };
  const [runs, total] = await Promise.all([
    db.comicRun.findMany({ where, orderBy: [{ newestAt: { sort: "desc", nulls: "last" } }, { id: "desc" }], take: MOST, select: { id: true, title: true, type: true, codeRating: true, faction: true, series: true, tags: true, issueCount: true, cover: { where: openCover, select: { print: true } }, issues: { select: { thread: { select: { id: true, timelineEventId: true } } } } } }),
    db.comicRun.count({ where }),
  ]);
  const threads = new Map(runs.flatMap((r) => r.issues.map((i) => [i.thread.id, r.id] as const)));
  const spoken = threads.size > 0 ? await db.post.groupBy({ by: ["threadId", "characterId"], where: { threadId: { in: [...threads.keys()] }, moderationStatus: "APPROVED", characterId: { not: null }, character: { approved: true } } }) : [];
  const casts = new Map(runs.map((r) => [r.id, new Set<string>()]));
  for (const s of spoken) casts.get(threads.get(s.threadId)!)!.add(s.characterId!);
  const everybody = [...new Set(spoken.map((s) => s.characterId!))];
  const linked = runs.flatMap((r) => r.issues.flatMap((i) => i.thread.timelineEventId ?? []));
  const [people, events, factions] = await Promise.all([
    db.character.findMany({ where: { id: { in: everybody } }, select: { id: true, name: true, alias: true } }),
    db.timelineEvent.findMany({ where: { moderationStatus: "APPROVED", OR: [{ characterIds: { hasSome: everybody } }, { id: { in: linked } }, { runId: { in: runs.map((r) => r.id) } }] }, take: 2000, select: { id: true, title: true, eraId: true, runId: true, characterIds: true, era: { select: { id: true, name: true, order: true } } } }),
    db.faction.findMany({ where: { slug: { in: runs.flatMap((r) => r.faction ?? []) } }, select: { slug: true, name: true, color: true } }),
  ]);
  const names = new Map(people.map((p) => [p.id, calledBy(p)]));
  // Which comics an event touches: the ones whose thread tells it, and the ones with somebody who was there.
  const touched = new Map<string, Set<string>>();
  const eras = new Map(runs.map((r) => [r.id, new Set<string>()]));
  for (const e of events) {
    if (e.runId) {
      eras.get(e.runId)?.add(e.eraId);
      continue;
    }
    const at = new Set<string>();
    for (const r of runs) {
      const tells = r.issues.some((i) => i.thread.timelineEventId === e.id);
      if (tells) eras.get(r.id)!.add(e.eraId);
      if (tells || e.characterIds.some((c) => casts.get(r.id)!.has(c))) at.add(r.id);
    }
    touched.set(e.id, at);
  }
  const edges: WeaveEdge[] = [];
  for (let i = 0; i < runs.length; i++)
    for (let j = i + 1; j < runs.length; j++) {
      const [a, b] = [runs[i], runs[j]];
      const cast = [...casts.get(a.id)!].filter((c) => casts.get(b.id)!.has(c)).map((c) => names.get(c)!);
      const shared = events.filter((e) => touched.get(e.id)?.has(a.id) && touched.get(e.id)?.has(b.id)).map((e) => e.title);
      const faction = !!a.faction && a.faction === b.faction;
      const crossover = crossovers(a.tags).includes(b.id) || crossovers(b.tags).includes(a.id);
      const weight = cast.length * 2 + Math.min(3, shared.length) + (faction ? 1 : 0) + (crossover ? 4 : 0);
      if (weight > 0) edges.push({ a: a.id, b: b.id, cast: cast.slice(0, 12), events: shared.slice(0, 6), faction, crossover, weight });
    }
  const usedEras = new Map(events.filter((e) => [...eras.values()].some((s) => s.has(e.eraId))).map((e) => [e.era.id, e.era]));
  return {
    nodes: runs.map((r) => ({ id: r.id, title: r.title, type: r.type, rating: r.codeRating, faction: r.faction, series: r.series, cover: r.cover?.print ?? null, issues: r.issueCount, cast: [...casts.get(r.id)!], eras: [...eras.get(r.id)!] })),
    // The strongest threads, if there are too many to follow.
    edges: edges.sort((x, y) => y.weight - x.weight).slice(0, 700),
    people: people.map((p) => ({ id: p.id, name: names.get(p.id)! })).sort((x, y) => x.name.localeCompare(y.name)),
    eras: [...usedEras.values()].sort((x, y) => x.order - y.order).map(({ id, name }) => ({ id, name })),
    factions,
    left: Math.max(0, total - runs.length),
  };
}

/** The same picture for a quarter of an hour, for everybody. What is only for adults comes out of it for whoever has not said that they are one. */
export async function getWeave(viewer: Viewer | null, now = Date.now()): Promise<Weave> {
  if (!kept || now - kept.at > KEEP) {
    const weave = buildWeave();
    kept = { at: now, weave };
    weave.catch(() => (kept = null));
  }
  const weave = await kept.weave;
  if (await isAdult(viewer)) return weave;
  const nodes = weave.nodes.filter((n) => n.rating !== "ADULTS_ONLY");
  const ids = new Set(nodes.map((n) => n.id));
  return { ...weave, nodes, edges: weave.edges.filter((e) => ids.has(e.a) && ids.has(e.b)) };
}
/** Something came onto the rack or left it. */
export const reweave = () => void (kept = null);
