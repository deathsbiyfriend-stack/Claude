import type { Metadata } from "next";
import { Portrait } from "@/components/avatar";
import Link from "@/components/link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "Factions" };

export default async function FactionsPage() {
  const factions = await db.faction.findMany({
    orderBy: { name: "asc" },
    include: { members: { where: { character: { approved: true } }, include: { character: { select: { id: true, name: true, alias: true, portraitUrl: true, stats: { select: { total: true } } } } } } },
  });
  const ranked = factions
    .map((f) => ({ ...f, members: f.members.sort((a, b) => (b.character.stats?.total ?? 0) - (a.character.stats?.total ?? 0)), power: f.members.reduce((sum, m) => sum + (m.character.stats?.total ?? 0), 0) }))
    .sort((a, b) => b.power - a.power);

  return (
    <div className="page pb-16">
      <PageHeader title="Factions">Teams, corps and conspiracies. A character can stand with one at a time, and members can start threads for it.</PageHeader>
      {ranked.length === 0 && <EmptyState title="No factions yet">An admin can add the first one.</EmptyState>}
      <ul className="space-y-1.5">
        {ranked.map((f) => (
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
                  <dd className="num text-3xl leading-none font-extrabold">{f.members.length}</dd>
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
    </div>
  );
}
