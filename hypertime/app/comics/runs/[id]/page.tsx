import { Check } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { cache, type ReactNode } from "react";
import { z } from "zod";
import { Portrait } from "@/components/avatar";
import { AdultGate } from "@/components/comics/adult-gate";
import { ComicCover, RatingMark } from "@/components/comics/cover";
import { LettersPage } from "@/components/comics/letters";
import { SpotMistake } from "@/components/comics/no-prize";
import { PullButton } from "@/components/comics/pull-button";
import { ModBar, OwnerBar, RestoreRun } from "@/components/comics/run-tools";
import { Variants } from "@/components/comics/variants";
import Link from "@/components/link";
import { EmptyState } from "@/components/page-header";
import { Story } from "@/components/story";
import { TimeAgo } from "@/components/time-ago";
import { Button } from "@/components/ui/button";
import { inPrint, isLive, monthName, readTime, ROLE_KEYS, ROLES, RUN_STATUS, RUN_TYPES } from "@/lib/comics/kinds";
import { bibleOf, getRun, type IssueRow, type RunView } from "@/lib/comics/read";
import { restoreBy } from "@/lib/comics/runs";
import { db } from "@/lib/db";
import { endWords } from "@/lib/nemesis/words";
import { cn } from "@/lib/utils";
import { getViewer } from "@/lib/viewer";

const load = cache(async (id: string) => (z.uuid().safeParse(id).success ? getRun(id, await getViewer()) : null));

export async function generateMetadata({ params }: PageProps<"/comics/runs/[id]">): Promise<Metadata> {
  const run = await load((await params).id);
  if (!run) return { title: "Comic not found" };
  if (run.gate) return { title: run.title };
  return { title: run.title, description: run.blurb.slice(0, 200), openGraph: run.rating === "ADULTS_ONLY" ? undefined : { title: run.title, description: run.blurb.slice(0, 200), images: run.cover?.src && !run.cover.waiting ? [{ url: run.cover.src, width: 1000, height: 1500 }] : undefined } };
}

const whole = "outline-none after:absolute after:inset-0 after:z-10 after:rounded-md focus-visible:after:ring-4 focus-visible:after:ring-ring";

export default async function RunPage({ params }: PageProps<"/comics/runs/[id]">) {
  const { id } = await params;
  const [r, viewer] = await Promise.all([load(id), getViewer()]);
  if (!r) notFound();
  if (r.gate) return <AdultGate title={r.title} />;
  const [bible, waiting] = await Promise.all([bibleOf(id, viewer), r.can.own ? db.comicLetter.count({ where: { runId: id, status: "SUBMITTED" } }) : 0]);
  const read = `/comics/runs/${id}/read`;
  const done = r.issues.length > 0 && r.issues.every((i) => i.read);
  const words = r.issues.reduce((n, i) => n + i.words, 0);
  return (
    <article className="pb-16">
      <header className="relative isolate overflow-hidden bg-[#0a0a12] text-white">
        {r.cover?.src && (
          <span className="absolute inset-0 -z-10 opacity-45" aria-hidden>
            <Image src={r.cover.src} alt="" fill sizes="40vw" className="scale-125 object-cover blur-2xl" />
          </span>
        )}
        <span className="absolute inset-0 -z-10 bg-gradient-to-r from-[#0a0a12]/20 via-[#0a0a12]/70 to-[#0a0a12]" aria-hidden />
        <div className="page grid items-center gap-x-12 gap-y-8 py-10 md:grid-cols-[minmax(0,20rem)_1fr] md:py-14">
          <Link href={r.issues.length > 0 ? read : `/comics/runs/${id}`} className="mx-auto block w-3/5 max-w-80 rotate-[-1.5deg] shadow-2xl transition-transform outline-none hover:rotate-0 focus-visible:ring-4 focus-visible:ring-ring md:w-full" aria-label={`Read ${r.title}`}>
            <ComicCover cover={r.cover} title={r.title} line={r.subtitle} sizes="(min-width: 768px) 320px, 60vw" preload />
          </Link>
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2 font-semibold">
              <RatingMark rating={r.rating} />
              <span className="inline-flex h-6 items-center rounded-sm bg-white/18 px-2 text-[0.8125rem] font-bold">{RUN_STATUS[r.status].name}</span>
              <span className="text-white/85">{RUN_TYPES[r.type].name}</span>
            </p>
            <h1 className="display mt-3 text-5xl [overflow-wrap:anywhere] sm:text-6xl lg:text-7xl">{r.title}</h1>
            {r.subtitle && <p className="mt-2 text-2xl font-semibold text-[#ffc629] [overflow-wrap:anywhere]">{r.subtitle}</p>}
            <p className="mt-4 max-w-2xl text-lg leading-relaxed whitespace-pre-line text-white/92 [overflow-wrap:anywhere]">{r.blurb}</p>
            <Credits run={r} />
            <div className="mt-7 flex flex-wrap items-center gap-2">
              {r.issues.length > 0 && (
                <Button asChild variant="gold" size="lg">
                  <Link href={read}>{r.goOn !== null ? `Go on with #${r.goOn}` : done ? "Read it again" : "Read it"}</Link>
                </Button>
              )}
              {isLive(r.status) && r.status !== "CANCELLED" && r.status !== "COMPLETED" && !r.can.own && r.type !== "ONE_SHOT" && <PullButton runId={id} title={r.title} pulling={r.pulling} size="lg" className="border-white/60 bg-black/30 text-white hover:bg-black/50" />}
            </div>
            <p className="mt-4 text-sm text-white/75">
              {r.issues.length} {r.issues.length === 1 ? "issue" : "issues"}
              {words > 0 && `. ${readTime(words)}`}
              {r.pulls > 0 && `. On ${r.pulls} pull ${r.pulls === 1 ? "list" : "lists"}`}
              {r.newestAt && (
                <>
                  . Last issue <TimeAgo date={r.newestAt} />
                </>
              )}
            </p>
          </div>
        </div>
      </header>

      <div className="page">
        {r.deletedAt && r.can.own && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-md border border-crimson bg-crimson/12 p-5">
            <p className="font-semibold">You deleted this comic. You can bring it back until {restoreBy(r.deletedAt).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" })}.</p>
            <RestoreRun run={r} />
          </div>
        )}
        {r.can.edit && <OwnerBar run={{ id, title: r.title, status: r.status, comment: r.comment, issues: r.issues.length, words, hidden: r.hidden }} waiting={waiting} admin={!r.can.own} />}
        {r.can.moderate && !r.deletedAt && <ModBar run={r} mine={r.can.own} />}

        {r.awards.length > 0 && (
          <ul className="mt-6 flex flex-wrap gap-2">
            {r.awards.map((a) => (
              <li key={`${a.kind}${a.month}`} className="rounded-sm bg-gold px-3 py-1 font-bold text-(--on-gold)">
                <Link href="/comics/cover-of-the-month" className="hover:underline">
                  {a.kind === "COVER" ? "Cover" : "Letter"} of the Month, {monthName(a.month)}
                </Link>
              </li>
            ))}
          </ul>
        )}

        <Section id="issues" title="Issues">
          {r.issues.length === 0 ? (
            <EmptyState title="No issues yet" action={r.can.edit && <Button asChild variant="gold"><Link href={`/comics/runs/${id}/edit#issues`}>Add the first issue</Link></Button>}>
              An issue is a thread that somebody in this comic wrote.
            </EmptyState>
          ) : (
            <ol className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {r.issues.map((i) => (
                <Issue key={i.id} issue={i} run={r} read={read} />
              ))}
            </ol>
          )}
        </Section>

        {(r.variants.length > 0) && (
          <Section id="variants" title="Variant covers">
            <Variants title={r.title} main={r.cover} variants={r.variants} owner={r.owner.username} />
          </Section>
        )}

        {r.cast.length > 0 && (
          <Section id="cast" title="Starring">
            <ul className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-5 lg:grid-cols-8">
              {r.cast.map((c) => (
                <li key={c.id} className="relative">
                  <Portrait src={c.portraitUrl} name={c.name} className="w-full" sizes="140px" />
                  <Link href={`/characters/${c.id}`} className={cn("mt-1.5 block leading-tight font-bold [overflow-wrap:anywhere]", whole)}>
                    {c.name}
                  </Link>
                  {c.first && c.first.runId === id && <p className="mt-1 w-fit rounded-sm bg-gold px-1.5 text-xs leading-5 font-bold text-(--on-gold)">1st appearance, #{c.first.issueNumber}</p>}
                </li>
              ))}
            </ul>
          </Section>
        )}

        {(isLive(r.status) || r.letters.length > 0) && (
          <section id="letters" className="mt-14 scroll-mt-20">
            <LettersPage run={r} letters={r.letters} issues={r.issues.map(({ id, issueNumber, title }) => ({ id, issueNumber, title }))} open={inPrint(r.status)} own={r.can.own} />
          </section>
        )}

        {r.soapbox && (
          <Section id="soapbox" title="The Soapbox">
            <div className="flex flex-col gap-6 rounded-md bg-card p-6 sm:flex-row sm:p-8">
              {r.soapbox.picture && <Image src={r.soapbox.picture.src} alt={r.soapbox.picture.alt} width={r.soapbox.picture.width} height={r.soapbox.picture.height} sizes="200px" placeholder="blur" blurDataURL={r.soapbox.picture.blur} className="h-auto w-40 self-start rounded-sm" />}
              <div className="min-w-0 max-w-prose">
                {r.soapbox.title && <h3 className="mb-3 text-2xl [overflow-wrap:anywhere]">{r.soapbox.title}</h3>}
                <Story>{r.soapbox.body}</Story>
                {r.soapbox.signature && <p className="mt-4 text-lg font-bold">{r.soapbox.signature}</p>}
              </div>
            </div>
          </Section>
        )}

        <Elsewhere run={r} />

        {bible && (bible.premise || bible.cast || bible.plans) && (
          <Section id="bible" title="Series bible">
            <div className="rounded-md border-2 border-dashed border-input p-5 sm:p-7">
              <p className="mb-5 text-muted-foreground">Only the people credited on this comic can see this.</p>
              <dl className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                {([["Premise", bible.premise], ["Cast notes", bible.cast], ["Where it is going", bible.plans]] as const).filter(([, t]) => t).map(([name, text]) => (
                  <div key={name}>
                    <dt className="text-xl font-bold [font-stretch:84%]">{name}</dt>
                    <dd className="mt-1.5 leading-relaxed whitespace-pre-line [overflow-wrap:anywhere]">{text}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </Section>
        )}

        {r.can.report && r.issues.length > 0 && (
          <div className="mt-14 flex flex-wrap items-center justify-between gap-4 rounded-md bg-card p-5">
            <p className="max-w-xl">
              <strong>Did something not add up?</strong> A cape in the wrong colour, a dead man walking? Tell us, and you may win a{" "}
              <Link href="/registry/no-prizes" className="inline-link">
                No-Prize
              </Link>
              .
            </p>
            <SpotMistake comic={r} issues={r.issues.map(({ id, issueNumber, title }) => ({ id, issueNumber, title }))} />
          </div>
        )}
      </div>
    </article>
  );
}

const Section = ({ id, title, children }: { id: string; title: string; children: ReactNode }) => (
  <section id={id} className="mt-14 scroll-mt-20" aria-labelledby={`${id}-title`}>
    <h2 id={`${id}-title`} className="mb-5 text-4xl">
      {title}
    </h2>
    {children}
  </section>
);

function Credits({ run: r }: { run: RunView }) {
  const lines = ROLE_KEYS.flatMap((role) => {
    const people = r.credits.filter((c) => c.role === role);
    return people.length > 0 ? [{ role, people }] : [];
  });
  return (
    <dl className="mt-5 flex flex-wrap gap-x-7 gap-y-2">
      {lines.map(({ role, people }) => (
        <div key={role}>
          <dt className="text-sm text-white/75">{ROLES[role].line}</dt>
          <dd className="font-bold">
            {people.map((c, i) => (
              <span key={c.id}>
                {i > 0 && (i === people.length - 1 ? " and " : ", ")}
                {c.user ? (
                  <Link href={`/u/${c.user.username}`} className="hover:underline">
                    {c.user.username}
                  </Link>
                ) : (
                  c.name
                )}
              </span>
            ))}
          </dd>
        </div>
      ))}
      <div>
        <dt className="text-sm text-white/75">Published by</dt>
        <dd className="font-bold">{r.imprint ? `${r.imprint.name}, a Skepseis imprint` : "Skepseis Comics"}</dd>
      </div>
    </dl>
  );
}

function Issue({ issue: i, run: r, read }: { issue: IssueRow; run: RunView; read: string }) {
  return (
    <li className="relative flex gap-4 rounded-md bg-card p-3 transition-colors hover:bg-accent sm:gap-5 sm:p-4" data-testid="issue">
      <ComicCover cover={i.cover ?? (i.issueNumber === r.issues[0].issueNumber ? r.cover : null)} title={r.title} number={i.issueNumber} line={i.title} sizes="96px" className="w-20 shrink-0 self-start shadow-md sm:w-24" />
      <div className="flex min-w-0 flex-1 flex-col">
        <h3 className="text-xl leading-tight [overflow-wrap:anywhere]">
          <Link href={`${read}?issue=${i.id}`} className={whole}>
            #{i.issueNumber}
            {i.title && ` ${i.title}`}
          </Link>
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {readTime(i.words)}
          {i.publishedAt && (
            <>
              , out <TimeAgo date={i.publishedAt} />
            </>
          )}
        </p>
        {i.nextIssueTeaser && <p className="mt-2 line-clamp-2 leading-snug italic">{i.nextIssueTeaser}</p>}
        {i.bosses.map((b) => (
          <p key={b.id} className="mt-2 w-fit rounded-sm bg-crimson px-2 py-0.5 text-sm font-bold text-white" data-testid="boss-line">
            {endWords(b.outcome, null, b.nemesisName).title}
          </p>
        ))}
        <p className="mt-auto flex flex-wrap items-center gap-x-4 pt-3 text-sm">
          {i.read && (
            <span className="flex items-center gap-1 font-bold text-good">
              <Check className="size-4" aria-hidden /> Read
            </span>
          )}
          <Link href={`/threads/${i.thread.id}`} className="inline-link relative z-20">
            The thread
          </Link>
        </p>
      </div>
    </li>
  );
}

function Elsewhere({ run: r }: { run: RunView }) {
  const chip = "block rounded-md bg-card px-4 py-3 font-semibold transition-colors hover:bg-accent";
  const groups: [string, ReactNode[]][] = [
    ["Crosses over with", r.crossovers.map((c) => <Link key={c.id} href={`/comics/runs/${c.id}`} className={chip}>{c.title}</Link>)],
    [
      "In these reading orders",
      r.orders.map((o) => (
        <Link key={o.id} href={`/comics/reading-orders/${o.id}`} className={chip}>
          {o.title}
          <span className="block text-sm font-normal text-muted-foreground">{o.isOfficial ? "Official" : `${o.issues} issues`}</span>
        </Link>
      )),
    ],
    ["Bound in", r.trades.map((t) => <Link key={t.id} href={`/comics/trades/${t.id}`} className={chip}>{t.title}<span className="block text-sm font-normal text-muted-foreground">Volume {t.volumeNumber}</span></Link>)],
    [
      "More of this",
      [
        r.series && <Link key="s" href={`/rack?series=${encodeURIComponent(r.series)}#rack`} className={chip}>The series {r.series}</Link>,
        r.faction && <Link key="f" href={`/factions/${r.faction.slug}`} className={chip}>{r.faction.name}</Link>,
        r.setting && <Link key="p" href={r.setting.href} className={chip}>{r.setting.name}</Link>,
        r.eventId && <Link key="e" href={`/timeline?event=${r.eventId}`} className={chip}>Its place on the Time Stream</Link>,
        inPrint(r.status) && <Link key="w" href={`/comics/weave?run=${r.id}`} className={chip}>Its place on the Weave</Link>,
        ...r.genres.map((g) => <Link key={g} href={`/rack?genre=${encodeURIComponent(g)}#rack`} className={chip}>{g}</Link>),
      ].filter(Boolean),
    ],
  ];
  const full = groups.filter(([, items]) => items.length > 0);
  if (full.length === 0) return null;
  return (
    <Section id="more" title="Follow the thread">
      <div className="grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
        {full.map(([title, items]) => (
          <div key={title}>
            <h3 className="mb-2.5 text-xl">{title}</h3>
            <ul className="space-y-1.5">
              {items.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Section>
  );
}
