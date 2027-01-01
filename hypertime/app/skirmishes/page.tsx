import type { Metadata } from "next";
import { Portrait } from "@/components/avatar";
import { Pager } from "@/components/forum/thread-list";
import Link from "@/components/link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { SkirmishTag, Versus } from "@/components/skirmish/bits";
import { TimeAgo } from "@/components/time-ago";
import { Button } from "@/components/ui/button";
import { FILTERS, skirmishHub, type HubFilter, type SkirmishRow } from "@/lib/skirmish/read";
import { clockWords, endWords, PAY_RULE, versus } from "@/lib/skirmish/words";
import { cn } from "@/lib/utils";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Skirmishes", description: "Team against team, up to four on each side." };

export default async function SkirmishesPage({ searchParams }: PageProps<"/skirmishes">) {
  const { show, page: at } = await searchParams;
  const viewer = await getViewer();
  const filter = typeof show === "string" && show in FILTERS && (show !== "mine" || viewer) ? (show as HubFilter) : null;
  const page = Math.max(1, Math.trunc(Number(at)) || 1);
  const hub = await skirmishHub(viewer, { filter, page });
  const link = (to: HubFilter | null, n = 1) => `/skirmishes${to || n > 1 ? `?${new URLSearchParams({ ...(to && { show: to }), ...(n > 1 && { page: String(n) }) })}` : ""}`;
  const tabs: [HubFilter | null, string][] = [[null, "All of them"], ...(Object.entries(FILTERS) as [HubFilter, string][]).filter(([key]) => key !== "mine" || viewer)];
  const nothing = hub.lobbies.length + hub.live.length + hub.history.length === 0;
  const open = (
    <Button asChild variant="destructive" size="lg">
      <Link href="/skirmishes/new">Open a skirmish</Link>
    </Button>
  );
  return (
    <div className="page space-y-10 pb-16">
      <div>
        <PageHeader title="Skirmishes" actions={open}>
          Team against team, up to four on each side. Pick one and take a place, or open your own. {PAY_RULE}{" "}
          <Link href="/rules#skirmishes" className="inline-link">
            How skirmishes work
          </Link>
        </PageHeader>
        <nav aria-label="Which ones to show" className="flex flex-wrap gap-1">
          {tabs.map(([key, label]) => (
            <Link key={label} href={link(key)} scroll={false} aria-current={filter === key ? "true" : undefined} className={cn("rounded-md border border-transparent px-3 py-1.5 font-semibold hover:bg-accent", filter === key && "border-gold bg-accent")}>
              {label}
            </Link>
          ))}
        </nav>
      </div>
      {nothing && (
        <EmptyState title={filter === "mine" ? "You have not been in one yet" : filter === "join" ? "Nobody is waiting right now" : "Nothing here yet"} action={open}>
          {filter === "over" ? "No skirmish has been fought to the end yet." : "Open one, ask a few people by name, and see who shows up."}
        </EmptyState>
      )}
      {hub.lobbies.length > 0 && (
        <section>
          <h2 className="mb-4 text-4xl">Waiting for people</h2>
          <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {hub.lobbies.map((f) => (
              <Card key={f.id} fight={f} />
            ))}
          </ul>
        </section>
      )}
      {hub.live.length > 0 && (
        <section>
          <h2 className="mb-4 text-4xl">Going on now</h2>
          <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {hub.live.map((f) => (
              <Card key={f.id} fight={f} />
            ))}
          </ul>
        </section>
      )}
      {hub.history.length > 0 && (
        <section>
          <h2 className="mb-4 text-4xl">How it went</h2>
          <ul className="space-y-1.5">
            {hub.history.map((f) => (
              <Ended key={f.id} fight={f} />
            ))}
          </ul>
          <Pager page={page} pages={hub.pages} href={(n) => link(filter, n)} />
        </section>
      )}
    </div>
  );
}

const whole = "outline-none after:absolute after:inset-0 after:z-10 focus-visible:after:ring-4 focus-visible:after:ring-ring focus-visible:after:ring-inset";

function Card({ fight: f }: { fight: SkirmishRow }) {
  const lobby = f.stage === "LOBBY";
  const side = (key: "A" | "B") => ({ name: f[key].name, people: f[key].people.map((p) => ({ ...p, off: p.down })), free: lobby ? f[key].room - f[key].people.length : 0, health: lobby ? null : f[key].health });
  const room = f.A.room + f.B.room - f.A.people.length - f.B.people.length;
  return (
    <li className="relative flex flex-col overflow-hidden rounded-md bg-card" data-testid={lobby ? "skirmish-lobby" : "skirmish-live"}>
      <Versus
        className="grow"
        A={side("A")}
        B={side("B")}
        top={
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <SkirmishTag>{lobby ? (room === 0 ? "Everybody is in" : `Room for ${room === 1 ? "one" : room} more`) : `Round ${f.round}`}</SkirmishTag>
            {f.paused && <span className="inline-flex h-6 items-center rounded-sm bg-black/40 px-2 text-[0.8125rem] font-bold">Paused</span>}
          </div>
        }
      />
      <div className="px-4 py-3 sm:px-5">
        <h3 className="text-xl leading-tight [overflow-wrap:anywhere]">
          <Link href={`/threads/${f.threadId}#fight`} className={cn(whole, "after:rounded-md")}>
            {f.title}
          </Link>
        </h3>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {lobby ? `${f.join === "OPEN" ? "Anybody can join" : "By invitation"}. ${clockWords(f.hours)}.` : `${f.side ? f[f.side].name : "Somebody"} to move. ${clockWords(f.hours)}.`}
          {f.friendlyFire && " Friendly fire."} Opened by {f.owner} <TimeAgo date={f.when} />
        </p>
      </div>
    </li>
  );
}

function Ended({ fight: f }: { fight: SkirmishRow }) {
  const names = { A: f.A.name, B: f.B.name };
  const words = endWords(f.outcome!, f.how, names);
  const best = [...f.A.people, ...f.B.people].find((p) => p.mvp);
  const faces = (key: "A" | "B") => (
    <span data-team={key} className={cn("flex gap-1 border-b-4 border-(--team) pb-1", f.outcome !== key && f.outcome !== "DRAW" && "opacity-60 grayscale-[0.6]")}>
      {f[key].people.map((p) => (
        <span key={p.id} title={p.name}>
          <Portrait src={p.portraitUrl} name={p.name} className="w-8" sizes="32px" />
        </span>
      ))}
    </span>
  );
  return (
    <li className={cn("relative flex flex-wrap items-center gap-x-5 gap-y-3 rounded-md border-l-[6px] bg-card px-4 py-3 transition-colors hover:bg-accent", f.outcome === "DRAW" ? "border-input" : "border-gold")} data-testid="skirmish-over">
      <div className="min-w-0 flex-1 basis-60">
        <p className="text-lg leading-tight">
          <Link href={`/threads/${f.threadId}#fight`} className={cn("font-bold [font-stretch:88%] [overflow-wrap:anywhere]", whole, "after:rounded-md")}>
            {words.title}
          </Link>
        </p>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {versus(names)}. {f.round} {f.round === 1 ? "round" : "rounds"}, <TimeAgo date={f.when} />
          {best && `. ${best.name} did the most`}
        </p>
      </div>
      <div className="flex items-end gap-3">
        {faces("A")}
        {faces("B")}
      </div>
    </li>
  );
}
