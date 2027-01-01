import type { Metadata } from "next";
import Form from "next/form";
import { Portrait } from "@/components/avatar";
import { NpcTag } from "@/components/characters/npc-tag";
import { toLoadout } from "@/components/cosmetics";
import Link from "@/components/link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { RankBadge } from "@/components/rank-badge";
import { StatStrip } from "@/components/stat-panels";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { listRoster, type RosterCharacter } from "@/lib/characters";
import { db } from "@/lib/db";
import { getRanks } from "@/lib/economy";
import { sharedScale } from "@/lib/stats";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Roster" };

const one = (v: string | string[] | undefined) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 60) : undefined);
const select = "h-10 rounded-md border border-input bg-field px-3 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

export default async function RosterPage({ searchParams }: PageProps<"/roster">) {
  const params = await searchParams;
  // Ticked unless somebody said otherwise. An unticked box is not in the address, so the form says that it was sent.
  const npcs = params.npcs === undefined ? params.sent === undefined : params.npcs !== "0";
  const filter = { q: one(params.q), faction: one(params.faction), rank: one(params.rank), cast: npcs ? ("with" as const) : ("without" as const) };
  const [characters, factions, ranks] = await Promise.all([listRoster(filter), db.faction.findMany({ orderBy: { name: "asc" }, select: { slug: true, name: true } }), getRanks()]);
  const filtered = Boolean(filter.q || filter.faction || filter.rank);
  const changed = filtered || !npcs;
  const ranked = characters.filter((c) => !c.unranked);
  const beyond = characters.filter((c) => c.unranked);
  // NPCs are in the list, but only the characters people play are counted.
  const places = new Map(ranked.filter((c) => !c.isNpc).map((c, i) => [c.id, i + 1]));
  const scale = sharedScale((ranked.length > 0 ? ranked : beyond).map((c) => c.stats));

  return (
    <div className="page pb-16">
      <PageHeader
        title="Roster"
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/wanted">Wanted list</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/nemesis">Nemeses</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/skirmishes">Skirmishes</Link>
            </Button>
            <Button asChild variant="gold">
              <Link href="/characters/new">Create a character</Link>
            </Button>
          </>
        }
      >
        Every approved character, strongest first. NPCs stand between them, without a place of their own.
      </PageHeader>

      <Form action="/roster" className="mb-6 flex flex-wrap items-center gap-2">
        <Input name="q" defaultValue={filter.q} placeholder="Name or player" aria-label="Search by character or player name" className="w-60 max-sm:w-full" />
        <select name="faction" defaultValue={filter.faction ?? ""} aria-label="Faction" className={select} key={`f-${filter.faction}`}>
          <option value="">Any faction</option>
          {factions.map((f) => (
            <option key={f.slug} value={f.slug}>
              {f.name}
            </option>
          ))}
        </select>
        <select name="rank" defaultValue={filter.rank ?? ""} aria-label="Rank" className={select} key={`r-${filter.rank}`}>
          <option value="">Any rank</option>
          {ranks.map((r) => (
            <option key={r.rankName}>{r.rankName}</option>
          ))}
        </select>
        <input type="hidden" name="sent" value="1" />
        <label className="flex h-10 cursor-pointer items-center gap-2 px-1.5 font-semibold">
          <input type="checkbox" name="npcs" value="1" defaultChecked={npcs} key={`n-${npcs}`} className="size-5 accent-primary" />
          Show NPCs
        </label>
        <Button type="submit" variant="secondary">
          Filter
        </Button>
        {changed && (
          <Link href="/roster" className="inline-link ml-1">
            Clear
          </Link>
        )}
      </Form>

      {characters.length === 0 ? (
        <EmptyState title={filtered ? "No characters match" : "Nobody has been approved yet"}>{filtered ? "Try a shorter name, or clear the filters." : "The first approved character takes the top spot."}</EmptyState>
      ) : (
        <>
          {ranked.length > 0 && (
            <ol className="space-y-1.5">
              {ranked.map((c) => (
                <Row key={c.id} character={c} scale={scale} place={filtered ? undefined : (places.get(c.id) ?? "")} />
              ))}
            </ol>
          )}
          {beyond.length > 0 && (
            <section id="beyond" className={cn("scroll-mt-24", ranked.length > 0 && "mt-12")}>
              <h2 className="text-3xl">Beyond the ranking</h2>
              <p className="mt-1.5 mb-5 max-w-prose text-lg text-muted-foreground">{beyond.some((c) => c.isNpc) ? "They stand apart from the list above. They have a sheet like everyone, but do not take up a place." : "Too big to compare with anybody else. They have a sheet like everyone, but do not take up a place."}</p>
              <ul className="space-y-1.5">
                {beyond.map((c) => (
                  <Row key={c.id} character={c} scale={scale} />
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}

function Row({ character: c, scale, place }: { character: RosterCharacter; scale: number; place?: number | "" }) {
  const [main, ...subs] = c.memberships.map((m) => m.faction);
  return (
    <li className="relative flex items-center gap-4 overflow-hidden rounded-md bg-card pr-4 transition-colors focus-within:bg-accent hover:bg-accent sm:gap-6 sm:pr-6">
      {place !== undefined && <span className="num w-9 shrink-0 text-right text-2xl font-extrabold text-muted-foreground sm:w-14 sm:text-3xl">{place}</span>}
      <Portrait src={c.portraitUrl} name={c.name} loadout={toLoadout(c.cosmetics)} className="w-16 rounded-none sm:w-20" sizes="80px" />
      <div className="min-w-0 flex-1 py-3">
        <Link href={`/characters/${c.id}`} className="text-2xl leading-none font-extrabold [font-stretch:78%] outline-none after:absolute after:inset-0 after:rounded-md focus-visible:after:ring-3 focus-visible:after:ring-ring focus-visible:after:ring-inset sm:text-3xl">
          {c.alias || c.name}
        </Link>
        {c.isNpc && <NpcTag forum={c.isSystemNpc} className="ml-2.5 align-[0.2em]" />}
        <p className="mt-1 text-sm text-muted-foreground sm:text-[0.9375rem]">
          {c.alias && `${c.name}. `}
          {c.isSystemNpc ? "One of the forum’s NPCs" : `${c.isNpc ? "An NPC of" : "Played by"} ${c.user.username}`}
        </p>
      </div>
      {main && (
        <span className="hidden w-48 items-baseline gap-2 text-sm text-muted-foreground lg:flex">
          <span className="size-2.5 shrink-0 rounded-[2px]" style={{ background: main.color }} aria-hidden />
          <span className="min-w-0">
            {main.name}
            {subs.length > 0 && <span className="block truncate">{subs.map((t) => t.name).join(", ")}</span>}
          </span>
        </span>
      )}
      {c.stats && (
        <>
          <StatStrip stats={c.stats} scale={scale} className="hidden h-11 md:flex" />
          <span className="hidden w-36 sm:block">
            <RankBadge rank={c.stats.rank} />
          </span>
          <span className="num w-12 text-right text-2xl font-extrabold sm:w-18 sm:text-3xl">{c.stats.total}</span>
        </>
      )}
    </li>
  );
}
