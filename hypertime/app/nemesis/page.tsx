import type { Metadata } from "next";
import { Portrait } from "@/components/avatar";
import { Pager } from "@/components/forum/thread-list";
import Link from "@/components/link";
import { Cover, HealthBar, ThreatTag } from "@/components/nemesis/bits";
import { MyNemesisCard } from "@/components/nemesis/mine";
import { EmptyState, PageHeader } from "@/components/page-header";
import { RankBadge } from "@/components/rank-badge";
import { TimeAgo } from "@/components/time-ago";
import { Button } from "@/components/ui/button";
import { nemesisOf } from "@/lib/nemesis/nemesis";
import { ENDS, nemesisHub, type EndFilter, type FightRow, type NemesisCard } from "@/lib/nemesis/read";
import { endWords } from "@/lib/nemesis/words";
import { cn } from "@/lib/utils";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Nemesis", description: "Boss fights played by the people who write here." };

const FILTERS: [EndFilter | null, string][] = [
  [null, "All of them"],
  ["heroes", "Stopped"],
  ["nemesis", "Not stopped"],
  ["away", "Got away"],
];

export default async function NemesisPage({ searchParams }: PageProps<"/nemesis">) {
  const { how, page: at } = await searchParams;
  const viewer = await getViewer();
  const filter = typeof how === "string" && how in ENDS ? (how as EndFilter) : null;
  const page = Math.max(1, Math.trunc(Number(at)) || 1);
  const [hub, mine] = await Promise.all([nemesisHub(viewer, { filter, page }), viewer ? nemesisOf(viewer.id) : null]);
  const link = (to: EndFilter | null, n = 1) => `/nemesis${to || n > 1 ? `?${new URLSearchParams({ ...(to && { how: to }), ...(n > 1 && { page: String(n) }) })}` : ""}#record`;
  return (
    <div className="page space-y-14 pb-16">
      <div>
        <PageHeader
          title="Nemesis"
          actions={
            !mine && (
              <Button asChild variant="destructive" size="lg">
                <Link href={viewer ? "/nemesis/build" : "/login?next=/nemesis/build"}>Choose your Nemesis</Link>
              </Button>
            )
          }
        >
          Every player can have one Nemesis: an enemy they play themselves, and that others team up against. Two to five heroes, one fight, and more than one way to win it.{" "}
          <Link href="/rules#boss-fights" className="inline-link">
            How boss fights work
          </Link>
        </PageHeader>
        {mine && <MyNemesisCard mine={mine} />}
      </div>

      {(hub.lobbies.length > 0 || hub.live.length > 0) && (
        <section className="space-y-10">
          {hub.lobbies.length > 0 && (
            <div>
              <h2 className="mb-4 text-4xl">Heroes needed</h2>
              <ul className={cn("grid grid-cols-1 gap-4", hub.lobbies.length > 1 && "md:grid-cols-2")}>
                {hub.lobbies.map((f) => (
                  <Lobby key={f.id} fight={f} />
                ))}
              </ul>
            </div>
          )}
          {hub.live.length > 0 && (
            <div>
              <h2 className="mb-4 text-4xl">Going on now</h2>
              <ul className={cn("grid grid-cols-1 gap-4", hub.live.length > 1 && "md:grid-cols-2")}>
                {hub.live.map((f) => (
                  <LiveFight key={f.id} fight={f} />
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      <section>
        <h2 className="mb-4 text-4xl">Who is out there</h2>
        {hub.nemeses.length === 0 ? (
          <EmptyState title="Nobody yet" action={<Button asChild variant="gold"><Link href="/nemesis/build">Choose your Nemesis</Link></Button>}>
            Somebody has to be the first villain of this forum. It can be a character you play, or one of your NPCs.
          </EmptyState>
        ) : (
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {hub.nemeses.map((n) => (
              <AtLarge key={n.id} nemesis={n} />
            ))}
          </ul>
        )}
      </section>

      <section id="record" className="scroll-mt-20">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
          <h2 className="text-4xl">How it went</h2>
          {(hub.total > 0 || filter) && (
            <nav aria-label="Filter by how it ended" className="flex flex-wrap gap-1">
              {FILTERS.map(([key, label]) => (
                <Link key={label} href={link(key)} scroll={false} aria-current={filter === key ? "true" : undefined} className={cn("rounded-md border border-transparent px-3 py-1.5 font-semibold hover:bg-accent", filter === key && "border-gold bg-accent")}>
                  {label}
                </Link>
              ))}
            </nav>
          )}
        </div>
        {hub.history.length === 0 ? (
          <p className="rounded-md bg-card p-5 text-muted-foreground">{filter ? "Nothing ended that way yet." : "No boss fight has been fought to the end yet."}</p>
        ) : (
          <ul className="space-y-1.5">
            {hub.history.map((f) => (
              <Ended key={f.id} fight={f} />
            ))}
          </ul>
        )}
        <Pager page={page} pages={hub.pages} href={(n) => link(filter, n)} />
      </section>
    </div>
  );
}

const whole = "outline-none after:absolute after:inset-0 after:z-10 focus-visible:after:ring-4 focus-visible:after:ring-ring focus-visible:after:ring-inset";
const JOIN = { OPEN: "Open to anybody", APPROVAL: "Ask to join", INVITE: "By invitation" };
const Faces = ({ heroes, free = 0 }: { heroes: FightRow["heroes"]; free?: number }) => (
  <ul className="flex flex-wrap gap-1.5">
    {heroes.map((h) => (
      <li key={h.id} title={h.name}>
        <Portrait src={h.portraitUrl} name={h.name} className="w-9" sizes="36px" />
      </li>
    ))}
    {Array.from({ length: free }, (_, i) => (
      <li key={i} className="aspect-[4/5] w-9 rounded-sm border-2 border-dashed border-input" aria-hidden />
    ))}
  </ul>
);

function Lobby({ fight: f }: { fight: FightRow }) {
  const free = f.seats - f.heroes.length;
  return (
    <li>
      <Cover name={`Boss fight against ${f.nemesis.name}`} portraitUrl={f.nemesis.portraitUrl} className="h-full rounded-md">
        <div className="flex h-full max-w-[26rem] flex-col p-5 sm:p-6" data-testid="lobby">
          <ThreatTag tier={f.tier} />
          <h3 className="display mt-2.5 text-4xl [overflow-wrap:anywhere]">
            <Link href={`/threads/${f.threadId}#fight`} className={whole}>
              {f.nemesis.name}
            </Link>
          </h3>
          <p className="mt-1.5 text-white/90 [overflow-wrap:anywhere]">{f.title}</p>
          <p className="mt-1 text-sm text-white/75">
            Opened by {f.owner.username} <TimeAgo date={f.when} />
            {f.arena && `. ${f.arena}`}
          </p>
          <div className="mt-auto flex items-end justify-between gap-4 pt-5">
            <Faces heroes={f.heroes} free={free} />
          </div>
          <p className="mt-2 font-bold text-[#ffc629]">{free === 0 ? "Everybody is in" : `Room for ${free === 1 ? "one" : free} more. ${JOIN[f.join]}`}</p>
        </div>
      </Cover>
    </li>
  );
}

function LiveFight({ fight: f }: { fight: FightRow }) {
  return (
    <li>
      <Cover name={`Boss fight against ${f.nemesis.name}`} portraitUrl={f.nemesis.portraitUrl} raging={f.raging} className="nm-foot h-full rounded-md">
        <div className="flex h-full flex-col p-5 sm:p-6" data-testid="live-fight">
          <div className="flex flex-wrap gap-2">
            <ThreatTag tier={f.tier} />
            {f.paused && <span className="inline-flex h-6 items-center rounded-sm bg-white/20 px-2 text-[0.8125rem] font-bold">Paused</span>}
          </div>
          <h3 className="display mt-2.5 max-w-[60%] text-4xl [overflow-wrap:anywhere]">
            <Link href={`/threads/${f.threadId}#fight`} className={whole}>
              {f.nemesis.name}
            </Link>
          </h3>
          <p className="mt-1.5 max-w-[60%] text-white/90 [overflow-wrap:anywhere]">{f.title}</p>
          <div className="mt-auto space-y-2.5 pt-5">
            <Faces heroes={f.heroes} />
            <HealthBar hp={Math.round(f.health * 100)} maxHp={100} label={`HP of ${f.nemesis.name}, in percent`} className="!h-4" />
            <p className="text-sm text-white/85">
              Round {f.rounds}
              {f.phase > 1 && `, phase ${f.phase}`}
              {f.raging && ", past their breaking point"}
            </p>
          </div>
        </div>
      </Cover>
    </li>
  );
}

function AtLarge({ nemesis: n }: { nemesis: NemesisCard }) {
  return (
    <li className="relative flex gap-4 rounded-md border-l-[6px] border-crimson bg-card p-4 transition-colors hover:bg-accent" data-testid="nemesis-card">
      <Portrait src={n.portraitUrl} name={n.name} className="w-20 self-start" sizes="80px" />
      <div className="min-w-0 flex-1">
        <h3 className="text-xl leading-tight [overflow-wrap:anywhere]">
          <Link href={`/characters/${n.id}`} className={cn(whole, "after:rounded-md")}>
            {n.name}
          </Link>
        </h3>
        <p className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <ThreatTag tier={n.tier} />
          <RankBadge rank={n.rank} />
        </p>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Played by {n.player}
          {n.wins + n.losses > 0 && `. ${n.wins} won, ${n.losses} lost`}
        </p>
        <p className="mt-1.5 line-clamp-2 font-(family-name:--font-prose) text-sm italic">{n.intro}</p>
        {n.threadId && (
          <Link href={`/threads/${n.threadId}#fight`} className="relative z-20 mt-2 inline-block font-bold text-crimson-ink hover:underline">
            In a fight now
          </Link>
        )}
      </div>
    </li>
  );
}

const TONE = { won: "border-gold", stood: "border-crimson", fled: "border-input", off: "border-input" };
function Ended({ fight: f }: { fight: FightRow }) {
  const words = endWords(f.outcome!, f.how, f.nemesis.name);
  const best = f.heroes.find((h) => h.mvp);
  return (
    <li className={cn("relative flex flex-wrap items-center gap-x-5 gap-y-3 rounded-md border-l-[6px] bg-card px-4 py-3 transition-colors hover:bg-accent", TONE[words.tone])} data-testid="ended">
      <Portrait src={f.nemesis.portraitUrl} name={f.nemesis.name} className="w-12" sizes="48px" />
      <div className="min-w-0 flex-1 basis-60">
        <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-lg leading-tight">
          <Link href={`/threads/${f.threadId}#fight`} className={cn("font-bold [font-stretch:88%] [overflow-wrap:anywhere]", whole, "after:rounded-md")}>
            {words.title}
          </Link>
        </p>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {f.tier === "BOSS" ? "Boss" : "Elite"}, played by{" "}
          <Link href={`/u/${f.owner.username}`} className="relative z-20 font-semibold text-foreground hover:underline">
            {f.owner.username}
          </Link>
          . {f.rounds} {f.rounds === 1 ? "round" : "rounds"}, <TimeAgo date={f.when} />
          {best && f.outcome === "HEROES" && `. ${best.name} did the most`}
        </p>
      </div>
      <Faces heroes={f.heroes} />
    </li>
  );
}
