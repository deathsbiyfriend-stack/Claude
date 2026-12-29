import type { Metadata } from "next";
import { Portrait } from "@/components/avatar";
import Link from "@/components/link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { db } from "@/lib/db";
import { ON_SHOW } from "@/lib/npcs/filters";

export const metadata: Metadata = { title: "Factions" };

export default async function FactionsPage() {
  const factions = await db.faction.findMany({
    orderBy: { name: "asc" },
    include: { members: { where: { character: ON_SHOW }, include: { character: { select: { id: true, name: true, alias: true, portraitUrl: true, unranked: true, isNpc: true, stats: { select: { total: true } } } } } } },
  });
  // Everybody counts once, for their main team. One character beyond the ranking would put any team at the top, so those
  // do not count, and neither do NPCs: anybody could make five of them. They come after everybody else, too.
  const ranked = factions
    .map((f) => ({ ...f, members: f.members.sort((a, b) => Number(a.character.isNpc) - Number(b.character.isNpc) || (b.character.stats?.total ?? 0) - (a.character.stats?.total ?? 0)), npcs: f.members.filter((m) => m.character.isNpc).length, power: f.members.reduce((sum, m) => sum + (m.place > 0 || m.character.unranked || m.character.isNpc ? 0 : (m.character.stats?.total ?? 0)), 0) }))
    .sort((a, b) => b.power - a.power || b.members.length - a.members.length);
  const active = ranked.filter((f) => f.members.length > 0);
  const open = ranked.filter((f) => f.members.length === 0);

  return (
    <div className="page pb-16">
      <PageHeader title="Factions">Teams, corps and conspiracies. A character can have a main team and up to four sub-teams, and change them whenever they like. Everyone but the NPCs counts towards the total of their main team.</PageHeader>
      {ranked.length === 0 && <EmptyState title="No factions yet">An admin can add the first one.</EmptyState>}
      <ul className="space-y-1.5">
        {active.map((f) => (
          <li key={f.id} className="group relative overflow-hidden rounded-md bg-card transition-colors focus-within:bg-accent hover:bg-accent">
            <div className="flex flex-col gap-x-8 gap-y-5 p-5 pl-8 sm:p-7 sm:pl-12 lg:flex-row lg:items-center">
              <span className="absolute inset-y-0 left-0 w-3 sm:w-6 sm:[clip-path:polygon(0_0,60%_0,100%_100%,0_100%)]" style={{ background: f.color }} aria-hidden />
              <div className="min-w-0 flex-1">
                <h2 className="display text-4xl sm:text-5xl">
                  <Link href={`/factions/${f.slug}`} className="outline-none after:absolute after:inset-0 after:rounded-md focus-visible:after:ring-3 focus-visible:after:ring-ring focus-visible:after:ring-inset">
                    {f.name}
                  </Link>
                </h2>
                <p className="mt-2 text-lg text-muted-foreground">{f.motto}</p>
              </div>
              <div className="flex items-center gap-1.5">
                {f.members.slice(0, 5).map(({ character: c }) => (
                  <Portrait key={c.id} src={c.portraitUrl} name={c.alias || c.name} className="w-14" sizes="56px" />
                ))}
              </div>
              <dl className="flex gap-8 lg:w-52 lg:justify-end">
                <div>
                  <dt className="text-sm text-muted-foreground">Members</dt>
                  <dd className="num text-3xl leading-none font-extrabold">{f.members.length - f.npcs}</dd>
                  {f.npcs > 0 && (
                    <dd className="num mt-1 text-sm whitespace-nowrap text-muted-foreground">
                      and {f.npcs} {f.npcs === 1 ? "NPC" : "NPCs"}
                    </dd>
                  )}
                </div>
                <div>
                  <dt className="text-sm text-muted-foreground">Combined total</dt>
                  <dd className="num text-3xl leading-none font-extrabold">{f.power}</dd>
                </div>
              </dl>
            </div>
          </li>
        ))}
      </ul>
      {open.length > 0 && (
        <section className={active.length > 0 ? "mt-12" : undefined}>
          <h2 className="text-3xl">Waiting for a first member</h2>
          <p className="mt-1.5 mb-5 max-w-prose text-lg text-muted-foreground">Any approved character can be the one who starts it.</p>
          <ul className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {open.map((f) => (
              <li key={f.id} className="relative overflow-hidden rounded-md bg-card py-4 pr-4 pl-7 transition-colors focus-within:bg-accent hover:bg-accent">
                <span className="absolute inset-y-0 left-0 w-3" style={{ background: f.color }} aria-hidden />
                <h3 className="display text-2xl">
                  <Link href={`/factions/${f.slug}`} className="outline-none after:absolute after:inset-0 after:rounded-md focus-visible:after:ring-3 focus-visible:after:ring-ring focus-visible:after:ring-inset">
                    {f.name}
                  </Link>
                </h3>
                <p className="mt-1 text-muted-foreground">{f.motto}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
