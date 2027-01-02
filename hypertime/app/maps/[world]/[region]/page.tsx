import { ArrowRight, ChevronRight, EyeOff, Lock, Star } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Face } from "@/components/atlas/face";
import { MiniMap } from "@/components/atlas/mini-map";
import { MoveHerePage } from "@/components/atlas/move-here";
import { PinIcon } from "@/components/atlas/pin-icon";
import { SIGNS } from "@/components/atlas/signs";
import Link from "@/components/link";
import { TimeAgo } from "@/components/time-ago";
import { Button } from "@/components/ui/button";
import { myPeople } from "@/lib/atlas/presence";
import { PIN_ICONS, type PinIcon as PinKey } from "@/lib/atlas/icons";
import { agoInDays, DISPUTED, HAPPENINGS, INDEPENDENT, isStale, type Mode } from "@/lib/atlas/rules";
import { placePage } from "@/lib/atlas/view";
import { getViewer } from "@/lib/viewer";

const load = cache(async (world: string, region: string) => placePage(world, region, await getViewer()));

export async function generateMetadata({ params }: PageProps<"/maps/[world]/[region]">): Promise<Metadata> {
  const { world, region } = await params;
  const page = await load(world, region);
  return page ? { title: `${page.place.name}, ${page.world.name}`, description: page.place.about } : { title: "The Atlas" };
}

const since = (p: { mode: Mode; since: string }) => (p.mode === "HOME" ? "At home" : isStale(p.mode, p.since) ? `Last seen ${agoInDays(p.since)}` : `Since ${agoInDays(p.since)}`);

/** One place with everything that has to do with it: who is there, what goes on, and what ever happened. */
export default async function PlacePage({ params }: PageProps<"/maps/[world]/[region]">) {
  const { world: key, region } = await params;
  const [page, viewer] = await Promise.all([load(key, region), getViewer()]);
  if (!page) notFound();
  const { place, world, opens, people, coming, happening, teams, pins, threads, history, comics, pulse, parts } = page;
  const mine = viewer ? await myPeople(viewer.id) : [];
  const skin = viewer?.settings.mapSkin ?? "modern";
  const total = teams.reduce((sum, t) => sum + t.count, 0);
  const held = place.control === DISPUTED ? `Disputed between ${teams.slice(0, 2).map((t) => t.name).join(" and ") || "two teams"}.` : !place.control ? "Nobody holds it." : place.control === INDEPENDENT ? "No team holds it." : `Held by ${teams.find((t) => t.slug === place.control)?.name ?? "a team"}.`;
  const color = new Map(teams.map((t) => [t.slug, t.color]));
  const more = (inside: string | null) => (inside ? `, ${inside}` : "");
  const row = "flex items-start gap-3.5 rounded-md px-3 py-2.5 outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50";
  const quiet = people.length + coming.length + happening.length + threads.length + history.length + comics.length + pulse.length === 0;

  return (
    <>
      <div className="relative overflow-hidden bg-well">
        <MiniMap
          world={opens ?? world}
          geometry={opens ? null : place.geometry}
          color={color.get(place.control ?? "") ?? place.color}
          skin={skin}
          className="h-52 rounded-none border-0 md:absolute md:inset-y-0 md:right-0 md:h-auto md:w-[62%] md:[mask-image:linear-gradient(90deg,transparent,#000_34%)]"
        />
        <div className="page relative py-8 md:py-16">
          <nav aria-label="Where you are" className="flex flex-wrap items-center gap-1 font-semibold">
            {world.parent && (
              <>
                <Link href={world.parent.key === "earth" ? "/maps" : `/maps/${world.parent.key}`} className="inline-link">
                  {world.parent.name}
                </Link>
                <ChevronRight className="size-4" aria-hidden />
              </>
            )}
            <Link href={world.key === "earth" ? "/maps" : `/maps/${world.key}`} className="inline-link">
              {world.name}
            </Link>
          </nav>
          <h1 className="display mt-2 text-5xl text-balance sm:text-7xl md:max-w-[56%]">{place.name}</h1>
          {place.about && <p className="mt-3 max-w-xl text-xl text-pretty md:max-w-[44%]">{place.about}</p>}
          {place.hidden && (
            <p className="mt-3 flex items-center gap-2 font-semibold text-gold-ink">
              <EyeOff className="size-5" aria-hidden /> Hidden. Only the staff can see this page.
            </p>
          )}
          <div className="mt-6 flex flex-wrap items-start gap-3">
            {opens && (
              <Button asChild>
                <Link href={`/maps/${opens.key}`}>
                  Enter {opens.name} <ArrowRight aria-hidden />
                </Link>
              </Button>
            )}
            <Button asChild variant={opens ? "outline" : "default"}>
              <Link href={`/maps/${world.key}?place=${place.slug}`}>View on the Atlas</Link>
            </Button>
            {mine.length > 0 && <MoveHerePage mine={mine} regionId={place.id} name={place.name} />}
          </div>
        </div>
      </div>

      <div className="page grid gap-x-14 gap-y-12 pt-10 pb-16 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="min-w-0 space-y-12">
          {quiet && (
            <p className="text-lg text-muted-foreground">
              Nobody is here, and nothing has happened here yet.{" "}
              {viewer && (
                <Link href="/threads/new" className="inline-link">
                  Start the first thread in {place.name}.
                </Link>
              )}
            </p>
          )}
          {people.length > 0 && (
            <section data-testid="place-people">
              <h2 className="mb-4 text-3xl">
                Who is here <span className="num text-muted-foreground">{people.length}</span>
              </h2>
              <ul className="-mx-3 grid gap-1 sm:grid-cols-2">
                {people.map((p) => (
                  <li key={p.id}>
                    <Link href={`/characters/${p.id}`} className={`${row} items-center`}>
                      <Face name={p.name} src={p.face} size={48} ring={(p.team && color.get(p.team)) || undefined} stale={p.stale} />
                      <span className="min-w-0">
                        <span className="block truncate text-lg leading-tight font-bold">{p.name}</span>
                        <span className="block truncate text-sm text-muted-foreground">
                          {since(p)}
                          {p.pin ? `, ${p.place?.split(",")[0]}` : more(p.inside)}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {coming.length > 0 && (
            <section>
              <h2 className="mb-4 text-2xl">On their way here</h2>
              <ul className="flex flex-wrap gap-x-6 gap-y-3">
                {coming.map((p) => (
                  <li key={p.id}>
                    <Link href={`/characters/${p.id}`} className="flex items-center gap-2.5 font-semibold hover:underline">
                      <Face name={p.name} src={p.face} size={36} ring={(p.team && color.get(p.team)) || undefined} />
                      {p.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {happening.length > 0 && (
            <section data-testid="place-happening">
              <h2 className="mb-4 text-3xl">Happening now</h2>
              <ul className="-mx-3 space-y-1">
                {happening.map((h) => {
                  const Icon = SIGNS[h.kind];
                  const body = (
                    <>
                      <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-full text-[#0b1220]" style={{ background: h.color ?? HAPPENINGS[h.kind].color }}>
                        <Icon className="size-5" aria-hidden />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-lg leading-snug font-bold text-balance">{h.title}</span>
                        {h.about && <span className="block [overflow-wrap:anywhere]">{h.about}</span>}
                        <span className="block text-sm text-muted-foreground">
                          {HAPPENINGS[h.kind].name}
                          {more(h.inside)}, <TimeAgo date={h.when} />
                        </span>
                      </span>
                    </>
                  );
                  return (
                    <li key={h.id}>
                      {h.href ? (
                        <Link href={h.href} className={row}>
                          {body}
                        </Link>
                      ) : (
                        <div className="flex items-start gap-3.5 px-3 py-2.5">{body}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
          {history.length > 0 && (
            <section data-testid="place-history">
              <h2 className="mb-4 text-3xl">What happened here</h2>
              <ul className="-mx-3 space-y-0.5">
                {history.map((e) => (
                  <li key={e.id}>
                    <Link href={`/timeline#event-${e.id}`} className={row}>
                      {e.fixed ? <Star className="mt-1 size-4.5 shrink-0 fill-gold text-gold" aria-label="Fixed Point" /> : <span className="mt-2 mr-1 ml-1 size-2.5 shrink-0 rounded-full" style={{ background: e.era.color }} aria-hidden />}
                      <span className="min-w-0">
                        <span className="block leading-snug font-bold [overflow-wrap:anywhere]">{e.title}</span>
                        <span className="block text-sm text-muted-foreground">
                          {[e.era.name, e.date, e.inside].filter(Boolean).join(", ")}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {threads.length > 0 && (
            <section data-testid="place-threads">
              <h2 className="mb-4 text-3xl">Earlier scenes</h2>
              <ul className="-mx-3 space-y-0.5">
                {threads.map((t) => (
                  <li key={t.id}>
                    <Link href={`/threads/${t.id}`} className={row}>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2 leading-snug font-bold">
                          {t.title}
                          {t.locked && <Lock className="size-3.5 shrink-0 text-muted-foreground" aria-label="Closed" />}
                        </span>
                        <span className="block text-sm text-muted-foreground">
                          Started by {t.by}
                          {more(t.inside)}, <TimeAgo date={t.when} />
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {comics.length > 0 && (
            <section>
              <h2 className="mb-4 text-3xl">Comics set here</h2>
              <ul className="-mx-3 space-y-0.5">
                {comics.map((c) => (
                  <li key={c.id}>
                    <Link href={`/comics/runs/${c.id}`} className={row}>
                      <span className="min-w-0">
                        <span className="block leading-snug font-bold">
                          {c.title}
                          {c.subtitle && <span className="font-semibold text-muted-foreground"> {c.subtitle}</span>}
                        </span>
                        <span className="block text-sm text-muted-foreground">
                          {c.issues === 1 ? "1 issue" : `${c.issues} issues`}, by {c.by}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="space-y-9">
          <section>
            <h2 className="text-2xl">Who holds it</h2>
            <p className="mt-2 font-semibold">{held}</p>
            {total > 0 && (
              <>
                <div className="mt-3 flex h-3 overflow-hidden rounded-full" aria-hidden>
                  {teams.map((t) => (
                    <span key={t.slug} style={{ flexGrow: t.count, background: t.color }} className="border-r border-background last:border-0" />
                  ))}
                </div>
                <ul className="mt-3 space-y-1">
                  {teams.map((t) => (
                    <li key={t.slug} className="flex items-center gap-2.5">
                      <span className="size-3 rounded-full border border-foreground/40" style={{ background: t.color }} aria-hidden />
                      <span className="min-w-0 flex-1 truncate">{t.slug === INDEPENDENT ? t.name : <Link href={`/factions/${t.slug}`} className="hover:underline">{t.name}</Link>}</span>
                      <span className="num font-bold">{t.count}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
          {parts.length > 0 && (
            <section>
              <h2 className="mb-2 text-2xl">Inside {opens?.name ?? place.name}</h2>
              <ul className="flex flex-wrap gap-x-4 gap-y-1.5">
                {parts.map((p) => (
                  <li key={p.href}>
                    <Link href={p.href} className="inline-link font-semibold">
                      {p.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {pins.length > 0 && (
            <section data-testid="place-pins">
              <h2 className="mb-3 text-2xl">Addresses</h2>
              <ul className="space-y-1">
                {pins.map((p) => (
                  <li key={p.id}>
                    <Link href={`/maps/${world.key}?pin=${p.id}`} className={`${row} -mx-3`}>
                      <span className="grid size-9 shrink-0 place-items-center rounded-md text-[#0b1220]" style={{ background: p.color ?? "#ffc629" }}>
                        <PinIcon icon={p.icon} className="size-5" />
                      </span>
                      <span className="min-w-0">
                        <span className="block leading-snug font-bold">{p.name}</span>
                        <span className="block text-sm text-muted-foreground">{p.status === "PENDING" ? "Waiting for a moderator" : p.about || PIN_ICONS[p.icon as PinKey]}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {pulse.length > 0 && (
            <section data-testid="place-pulse">
              <h2 className="mb-3 text-2xl">Posted from here</h2>
              <ul className="space-y-2">
                {pulse.map((p) => (
                  <li key={p.id}>
                    <Link href={`/phone/pulse/${p.id}`} className="block rounded-md border px-3.5 py-2.5 hover:bg-accent">
                      <span className="text-sm text-muted-foreground">
                        @{p.by.handle}
                        {more(p.inside)}, <TimeAgo date={p.when} />
                      </span>
                      <span className="block [overflow-wrap:anywhere]">{p.text || "A picture"}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </>
  );
}
