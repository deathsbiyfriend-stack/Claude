import { ArrowRight, Newspaper, Swords, Wrench } from "lucide-react";
import Image from "next/image";
import { HomeMap } from "@/components/atlas/home-map";
import { Portrait, UserAvatar } from "@/components/avatar";
import { toLoadout } from "@/components/cosmetics";
import { HomeCorner } from "@/components/comics/home-corner";
import { BoardList } from "@/components/forum/board-list";
import { HeroPanels } from "@/components/hero-panels";
import Link from "@/components/link";
import { OnlineCount } from "@/components/online-count";
import { ScaleBars } from "@/components/scale/badge";
import { RankBadge } from "@/components/rank-badge";
import { StatusTag } from "@/components/page-header";
import { SkirmishRows } from "@/components/skirmish/rows";
import { Story } from "@/components/story";
import { TurnMark } from "@/components/threads/turn-mark";
import { PhoneLink } from "@/components/shell/phone-button";
import { Star } from "@/components/timeline/star";
import { TimeAgo } from "@/components/time-ago";
import { Button } from "@/components/ui/button";
import { atAGlance } from "@/lib/atlas/view";
import { listRoster } from "@/lib/characters";
import { freeToClaim } from "@/lib/claims";
import { comicsForHome } from "@/lib/comics/around";
import { boardOverview, deskFor, latestNews, latestPosts } from "@/lib/home";
import { latestPosts as latestOnPulse } from "@/lib/phone/pulse";
import type { Viewer } from "@/lib/roles";
import { fightsNow } from "@/lib/nemesis/read";
import { skirmishesNow } from "@/lib/skirmish/read";
import { count } from "@/lib/threads/turns";
import { latestEvents } from "@/lib/timeline/read";
import { years } from "@/lib/timeline/stream";
import { getViewer } from "@/lib/viewer";

export default async function HomePage() {
  const viewer = await getViewer();
  const [boards, announcements, dropped, posts, history, top, pulse, bosses, skirmishes, comics, glance] = await Promise.all([
    boardOverview(viewer),
    latestNews(),
    freeToClaim(),
    latestPosts(6),
    latestEvents(3),
    listRoster({ ranked: true, take: 5 }),
    viewer ? latestOnPulse(3) : [],
    fightsNow(viewer, 3),
    skirmishesNow(viewer, 3),
    comicsForHome(viewer),
    atAGlance(),
  ]);

  return (
    <>
      {viewer ? <Desk viewer={viewer} /> : <Hero />}

      <div className="page grid grid-cols-1 gap-x-12 gap-y-12 pt-10 pb-16 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <BoardList boards={boards} />

        <aside className="space-y-10">
          <OnlineCount />
          {bosses.length > 0 && (
            <section data-testid="home-bosses">
              <h2 className="mb-3 text-2xl">
                <Link href="/nemesis" className="hover:underline">
                  Boss fights
                </Link>
              </h2>
              <ul className="space-y-1.5">
                {bosses.map((f) => (
                  <li key={f.id}>
                    <Link href={`/threads/${f.threadId}#fight`} className="flex items-center gap-3 rounded-md border-l-[6px] border-crimson bg-card px-3 py-2.5 hover:bg-accent">
                      <Portrait src={f.nemesis.portraitUrl} name={f.nemesis.name} className="w-11" sizes="44px" />
                      <span className="min-w-0 leading-snug">
                        <span className="block truncate font-bold">{f.nemesis.name}</span>
                        <span className="block text-sm text-muted-foreground">{f.stage === "LIVE" ? `Round ${f.rounds} against ${f.heroes.length} heroes` : f.heroes.length < f.seats ? `Needs heroes: ${f.heroes.length} of ${f.seats} are in` : "Everybody is in"}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {skirmishes.length > 0 && (
            <section data-testid="home-skirmishes">
              <h2 className="mb-3 text-2xl">
                <Link href="/skirmishes" className="hover:underline">
                  Skirmishes
                </Link>
              </h2>
              <SkirmishRows fights={skirmishes} />
            </section>
          )}
          <HomeCorner comics={comics} />
          {announcements.length > 0 && (
            <section>
              <h2 className="mb-3 text-2xl">Announcements</h2>
              <ul className="space-y-5">
                {announcements.map((a) => (
                  <li key={a.id}>
                    <h3 className="text-lg leading-tight [font-stretch:88%]">{a.title}</h3>
                    <p className="mt-0.5 mb-1.5 text-sm text-muted-foreground">
                      {a.author.username}, <TimeAgo date={a.publishedAt} />
                    </p>
                    <Story compact className="font-sans text-[0.9375rem]">
                      {a.content}
                    </Story>
                  </li>
                ))}
              </ul>
              <Link href="/announcements" className="inline-link mt-3 inline-block">
                All announcements
              </Link>
            </section>
          )}
          {glance && <HomeMap glance={glance} skin={viewer?.settings.mapSkin} />}
          {dropped.length > 0 && (
            <section>
              <h2 className="mb-3 text-2xl">Free to claim</h2>
              <ul className="space-y-1">
                {dropped.map((n) => (
                  <li key={n.id} className="flex items-baseline justify-between gap-4">
                    <span className="min-w-0 truncate font-bold">{n.name}</span>
                    <TimeAgo date={n.publishedAt} className="shrink-0 text-sm text-muted-foreground" />
                  </li>
                ))}
              </ul>
              <Link href="/announcements" className="inline-link mt-3 inline-block">
                Who dropped them
              </Link>
            </section>
          )}
          {posts.length > 0 && (
            <section>
              <h2 className="mb-3 text-2xl">Latest</h2>
              <ul className="space-y-3.5">
                {posts.map((p) => (
                  <li key={p.id} className="flex gap-3">
                    {p.character ? <Portrait src={p.character.portraitUrl} name={p.character.name} className="w-10 self-start" sizes="40px" /> : <UserAvatar user={p.author} size={40} />}
                    <p className="min-w-0 leading-snug">
                      <span className="font-bold">{p.character ? p.character.alias || p.character.name : p.author.username}</span>{" "}
                      <span className="text-muted-foreground">{p.kind === "COMBAT" ? "took a turn in" : p.isOpening ? "opened" : "replied in"}</span>{" "}
                      <Link href={`/threads/${p.thread.id}#post-${p.id}`} className="inline-link">
                        {p.thread.title}
                      </Link>
                      <TimeAgo date={p.createdAt} className="mt-0.5 block text-sm text-muted-foreground" />
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {pulse.length > 0 && (
            <section data-testid="home-pulse">
              <h2 className="mb-3 text-2xl">
                <PhoneLink href="/phone/pulse" className="hover:underline">
                  On Pulse
                </PhoneLink>
              </h2>
              <ul className="space-y-1.5">
                {pulse.map((p) => (
                  <li key={p.id}>
                    <PhoneLink href={`/phone/pulse/${p.id}`} className="flex gap-3 rounded-md bg-card px-3 py-2.5 hover:bg-accent">
                      {p.author.avatar ? (
                        <Portrait src={p.author.avatar} name={p.author.name} className="w-9 self-start" sizes="36px" />
                      ) : (
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground" aria-hidden>
                          <Newspaper className="size-5" />
                        </span>
                      )}
                      <span className="min-w-0 flex-1 leading-snug">
                        <span className="flex items-baseline justify-between gap-3">
                          <span className="min-w-0 truncate font-bold">{p.author.name}</span>
                          <TimeAgo date={p.at} className="shrink-0 text-sm text-muted-foreground" />
                        </span>
                        <span className="line-clamp-2 text-[0.9375rem] [overflow-wrap:anywhere]">{p.text || (p.poll ? "Asked a question" : p.images.length > 0 ? "Posted a picture" : (p.attached?.title ?? ""))}</span>
                      </span>
                    </PhoneLink>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section data-testid="home-history">
            <h2 className="mb-3 text-2xl">
              <Link href="/timeline" className="hover:underline">
                The Time Stream
              </Link>
            </h2>
            {history.length > 0 ? (
              <ul className="relative space-y-3 before:absolute before:inset-y-1.5 before:left-[7px] before:w-[3px] before:rounded-full before:bg-input">
                {history.map((e) => (
                  <li key={e.id} className="relative pl-7 leading-snug">
                    {e.type === "FIXED_POINT" ? <Star className="absolute top-0 left-[8.5px] size-5.5 -translate-x-1/2 text-gold" /> : <span className="absolute top-1.5 left-[8.5px] size-2.5 -translate-x-1/2 rounded-full ring-3 ring-background" style={{ background: e.era.color }} aria-hidden />}
                    <Link href={`/timeline#event-${e.id}`} className="inline-link [overflow-wrap:anywhere]">
                      {e.title}
                    </Link>
                    <span className="mt-0.5 block text-sm text-muted-foreground">
                      {e.era.name}, years <span className="num">{years(e.era)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground">
                The history of this world is still blank.{" "}
                <Link href="/timeline" className="inline-link">
                  Write the first page of it
                </Link>
                .
              </p>
            )}
          </section>
          {top.length > 0 && (
            <section>
              <h2 className="mb-3 text-2xl">Top of the ranking</h2>
              <ol className="space-y-1">
                {top.map((c, i) => (
                  <li key={c.id}>
                    <Link href={`/characters/${c.id}`} className="-mx-2 flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-accent">
                      <span className="num w-4 text-xl font-extrabold text-muted-foreground">{i + 1}</span>
                      <Portrait src={c.portraitUrl} name={c.name} loadout={toLoadout(c.cosmetics)} className="w-9" sizes="36px" />
                      <span className="min-w-0 flex-1 truncate font-bold">{c.alias || c.name}</span>
                      {c.stats && <ScaleBars scale={c.stats.scale} className="text-lg" />}
                      <span className="num w-11 text-right text-lg font-extrabold" title="Might">{c.stats?.might}</span>
                    </Link>
                  </li>
                ))}
              </ol>
              <Link href="/roster" className="inline-link mt-3 inline-block">
                Full ranking
              </Link>
            </section>
          )}
        </aside>
      </div>

      {!viewer && (
        <section className="bg-well py-16">
          <div className="page">
            <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
              <h2 className="display max-w-xl text-5xl sm:text-6xl">Six numbers settle a fight</h2>
              <Link href="/rules" className="inline-link text-lg">
                Read the full rules
              </Link>
            </div>
            <HeroPanels />
          </div>
        </section>
      )}
    </>
  );
}

function Hero() {
  return (
    <section className="relative isolate overflow-hidden bg-well">
      <div className="page relative grid min-h-[34rem] items-center lg:min-h-[38rem]">
        <div className="relative z-10 max-w-[34rem] py-14 max-lg:max-w-md max-md:pt-[19rem]">
          <h1 className="display text-[clamp(3.6rem,8.5vw,7rem)]">
            Every story happened. <span className="text-gold-ink">Write yours.</span>
          </h1>
          <p className="mt-6 max-w-md text-lg leading-relaxed text-muted-foreground">
            Hypertime is a DC roleplay forum. Make a hero, a villain or someone new, write them into Gotham, Metropolis or deep space, and settle the fights with stats anyone can check.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild variant="gold" size="lg">
              <Link href="/register">Create an account</Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <Link href="/boards">Read the boards</Link>
            </Button>
          </div>
        </div>
      </div>
      {/* The cover falls along its own diagonal: gold, then crimson, then the art. */}
      <div className="absolute inset-x-0 top-0 h-72 md:inset-y-0 md:left-[42%] md:h-auto" aria-hidden>
        <div className="absolute inset-0 bg-gold md:[clip-path:polygon(0_0,100%_0,100%_100%,34%_100%)]" />
        <div className="absolute inset-0 bg-crimson max-md:bottom-1.5 md:left-3.5 md:[clip-path:polygon(0_0,100%_0,100%_100%,34%_100%)]" />
        <div className="absolute inset-0 max-md:bottom-3 md:left-7 md:[clip-path:polygon(0_0,100%_0,100%_100%,34%_100%)]">
          <Image src="/art/worlds-finest.webp" alt="" fill preload quality={88} sizes="(min-width: 768px) 60vw, 100vw" className="object-cover object-[50%_44%]" />
        </div>
      </div>
    </section>
  );
}

/** What a signed-in player sees first: anything that is waiting on them, and their characters. */
async function Desk({ viewer }: { viewer: Viewer }) {
  const { tasks, scenes, turns, characters, npcs, waiting } = await deskFor(viewer);
  const busy = tasks.length + scenes.length > 0;
  return (
    <section className="bg-well">
      <div className="page grid grid-cols-1 gap-x-12 gap-y-8 py-9 lg:grid-cols-2">
        <div>
          <h1 className="display text-4xl sm:text-5xl">{busy ? "Waiting on you" : `Nothing waiting, ${viewer.username}`}</h1>
          {busy ? (
            <ul className="mt-5 space-y-1.5">
              {tasks.map((t) => (
                <li key={t.key}>
                  <Link href={t.href} className="group flex items-center gap-4 rounded-md bg-card px-4 py-3 hover:bg-accent">
                    {t.tone === "fight" ? <Swords className="size-5 shrink-0 text-crimson-ink" aria-hidden /> : <Wrench className="size-5 shrink-0 text-gold-ink" aria-hidden />}
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold">{t.title}</span>
                      {t.detail && <span className="line-clamp-2 block text-sm text-muted-foreground">{t.detail}</span>}
                    </span>
                    <ArrowRight className="size-4.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1" aria-hidden />
                  </Link>
                </li>
              ))}
              {scenes.map((s) => (
                <li key={s.threadId} data-testid="home-turn">
                  <Link href={`/threads/${s.threadId}#post-${s.firstNew}`} className="group flex items-center gap-4 rounded-md bg-card px-4 py-3 hover:bg-accent">
                    <TurnMark turn="needs_response" className="mb-1" />
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold [overflow-wrap:anywhere]">{s.title}</span>
                      <span className="line-clamp-2 block text-sm text-muted-foreground">
                        {count(s.newPosts, "new post")} for {s.cast.find((c) => c.characterId === s.characterId)?.name}. {s.last.name} wrote <TimeAgo date={s.last.at} />
                      </span>
                    </span>
                    <ArrowRight className="size-4.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 max-w-md text-lg text-muted-foreground">Nobody is waiting for you to write or to fight, and nothing was sent back. A good moment to start something.</p>
          )}
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
            <Button asChild>
              <Link href="/threads/new">Start a thread</Link>
            </Button>
            {characters.length + npcs > 0 && (
              <Link href="/threads/tracker" className="inline-link font-semibold" data-testid="home-tracker">
                {turns > scenes.length ? `All ${turns} threads that wait for you` : "All your threads"}
              </Link>
            )}
            {waiting > 0 && (
              <p className="text-muted-foreground">
                {waiting} {waiting === 1 ? "character is" : "characters are"} with the moderators.
              </p>
            )}
          </div>
        </div>

        <div>
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4">
            <h2 className="text-2xl">Your characters</h2>
            {npcs > 0 && (
              <Link href="/me/npcs" className="inline-link">
                and {npcs === 1 ? "one NPC" : `${npcs} NPCs`}
              </Link>
            )}
          </div>
          {characters.length === 0 ? (
            <div className="flex items-center gap-6 rounded-md bg-card p-5">
              <Portrait src={null} name="Your character" className="w-24" />
              <div>
                <p className="text-lg leading-snug">You need a character to post in the city boards. Hero, villain or original.</p>
                <Button asChild variant="gold" className="mt-4">
                  <Link href="/characters/new">Create a character</Link>
                </Button>
              </div>
            </div>
          ) : (
            <ul className="flex flex-wrap gap-4">
              {characters.slice(0, 4).map((c) => (
                <li key={c.id} className="w-28 sm:w-32">
                  <Link href={`/characters/${c.id}`} className="group block">
                    <Portrait src={c.portraitUrl} name={c.name} loadout={toLoadout(c.cosmetics)} className="w-full transition-transform group-hover:-translate-y-1" sizes="128px" />
                    <span className="mt-2 block truncate text-lg leading-tight font-bold [font-stretch:84%] group-hover:underline">{c.alias || c.name}</span>
                  </Link>
                  <div className="mt-1.5">{c.moderationStatus === "APPROVED" && c.stats ? <RankBadge rank={c.stats.rank} /> : <StatusTag status={c.moderationStatus} label={c.moderationStatus === "PENDING" ? "In review" : undefined} />}</div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
