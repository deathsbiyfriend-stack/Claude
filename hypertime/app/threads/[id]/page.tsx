import { ArrowRight, CornerDownRight, History, Lock, MessagesSquare, Pin, Smartphone, Swords } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { cache } from "react";
import { z } from "zod";
import { PlaceLine } from "@/components/atlas/place-line";
import { CardsProvider } from "@/components/cards/cards-context";
import { ChallengeButton } from "@/components/combat/challenge-button";
import { FightPanel } from "@/components/combat/fight-panel";
import { ThreadLine } from "@/components/comics/thread-line";
import { BossPanel } from "@/components/nemesis/boss-panel";
import { BossStrip } from "@/components/nemesis/boss-strip";
import { SkirmishPanel } from "@/components/skirmish/panel";
import { SkirmishStrip } from "@/components/skirmish/strip";
import { CastList, TurnStrip } from "@/components/threads/cast-list";
import { CloseThread, ReopenThread } from "@/components/threads/close-thread";
import { EndPanel, readEnding } from "@/components/threads/end-panel";
import { Post } from "@/components/forum/post";
import { ReplyBox } from "@/components/forum/reply-box";
import { ThreadProvider } from "@/components/forum/thread-context";
import { PlayTheme, ThreadTools } from "@/components/forum/thread-tools";
import Link from "@/components/link";
import { StatusTag } from "@/components/page-header";
import { ThreadTheme } from "@/components/providers/music-provider";
import { PhoneLink } from "@/components/shell/phone-button";
import { TimeAgo } from "@/components/time-ago";
import { Button } from "@/components/ui/button";
import { elsewhere } from "@/lib/atlas/presence";
import { getBoard } from "@/lib/boards";
import { cardsFor, looksFor } from "@/lib/cards/cards";
import type { CardLive } from "@/lib/cards/view";
import { getOpenEncounter } from "@/lib/combat";
import { comicOfThread } from "@/lib/comics/around";
import { db } from "@/lib/db";
import { getBossFight, heroesToCall } from "@/lib/nemesis/read";
import { firstSpeaker } from "@/lib/npcs/groups";
import { speakersFor } from "@/lib/npcs/speakers";
import { talkOf } from "@/lib/phone/home";
import { getSkirmish, peopleToAsk } from "@/lib/skirmish/read";
import { getThread, type ThreadPost } from "@/lib/thread-view";
import { neighbours } from "@/lib/threads/closing";
import { castOf } from "@/lib/threads/tracker";
import { count, ENDING, mayReopen, REOPEN_HOURS } from "@/lib/threads/turns";
import { eventsOfThread } from "@/lib/timeline/read";
import { getViewer, isMod } from "@/lib/viewer";

const loadThread = cache(async (id: string) => (z.uuid().safeParse(id).success ? getThread(id, await getViewer()) : null));

export async function generateMetadata({ params }: PageProps<"/threads/[id]">): Promise<Metadata> {
  const thread = await loadThread((await params).id);
  return thread ? { title: thread.title } : {};
}

export default async function ThreadPage({ params, searchParams }: PageProps<"/threads/[id]">) {
  const viewer = await getViewer();
  const thread = await loadThread((await params).id);
  if (!thread) notFound();
  const mod = isMod(viewer);
  const board = await getBoard(thread.category);

  const [encounter, boss, skirmish, speakers, items, events, talk, comic, parts, { next, before }, { as }] = await Promise.all([
    getOpenEncounter(thread.id),
    getBossFight(thread.id, viewer),
    getSkirmish(thread.id, viewer),
    viewer ? speakersFor(viewer) : [],
    viewer ? db.inventory.findMany({ where: { userId: viewer.id, item: { type: "CONSUMABLE" } }, include: { item: true } }) : [],
    eventsOfThread(viewer, thread),
    viewer ? talkOf(thread.id) : 0,
    board?.inCharacter ? comicOfThread(viewer, thread) : { issue: null, offer: false },
    castOf(thread.id, viewer?.id),
    neighbours(viewer, thread),
    searchParams,
  ]);

  const flat = thread.posts.flatMap((p) => [p, ...p.replies]);
  const cast = [...new Map(flat.filter((p) => p.character).map((p) => [p.character!.id, p])).values()];
  const mine = new Set(speakers.map((s) => s.id));
  const others = cast.filter((p) => !mine.has(p.character!.id) && !p.character!.droppedAt).map((p) => ({ ...p.character!, player: p.author.username }));
  const last = flat.filter((p) => p.mine).at(-1);
  const first = firstSpeaker(speakers)?.id ?? null;
  const battle = boss?.stage === "LIVE" ? boss.battle : null;
  const fighting = battle ? [battle.boss, ...battle.heroes] : skirmish?.battle ? skirmish.battle.fighters : encounter?.status === "ACTIVE" ? encounter.fighters : [];
  const inFight = [...(encounter?.fighters ?? []).map((f) => f.characterId), ...(boss ? [boss.nemesis.id, ...boss.roster.map((r) => r.characterId)] : []), ...(skirmish?.seats ?? []).map((x) => x.characterId)].filter((id) => id !== null);
  const [cards, looks, callable, askable, away] = await Promise.all([
    cardsFor([...new Set([...cast.map((p) => p.character!.id), ...speakers.map((s) => s.id), ...inFight])], viewer, { threadId: thread.id, fighting: fighting.map((f) => f.characterId) }),
    looksFor(speakers.map((s) => s.id), thread.id),
    boss?.me.owner && boss.open ? heroesToCall(viewer!) : [],
    skirmish?.me.owner && skirmish.stage === "LOBBY" ? peopleToAsk(viewer!) : [],
    // Somebody who writes here may have come here. Only their player can say so.
    viewer && !viewer.needsConfirm && !thread.locked && thread.setting ? elsewhere(speakers.filter((s) => !s.isSystemNpc).map((s) => s.id), thread.setting.id) : {},
  ]);
  const live = Object.fromEntries(fighting.map(({ characterId, hp, maxHp, energy, maxEnergy, defending, statuses }): [string, CardLive] => [characterId, { hp, maxHp, energy, maxEnergy, defending, statuses }]));
  // The first time somebody speaks up, they get their whole card.
  const leads = new Set([...new Map(thread.posts.filter((p) => p.character).toReversed().map((p) => [p.character!.id, p.id])).values()]);
  /** Nobody is fighting here, so somebody could begin to. */
  const quiet = !encounter && (!boss || boss.stage === "OVER") && (!skirmish || skirmish.stage === "OVER") && !thread.locked;
  const canReply = Boolean(viewer) && (!thread.locked || mod);
  const own = viewer?.id === thread.author.id;
  const ending = readEnding(thread.ending);
  const reopen = mayReopen(thread, viewer);
  // Somebody who comes from their tracker answers as the character it is about.
  const asked = typeof as === "string" && mine.has(as) ? as : null;
  const opening = thread.posts.find((p) => p.isOpening);
  const wrote = flat.some((p) => p.mine);
  const placeable = events.length === 0 && board?.inCharacter && viewer && (mod || wrote);
  // eslint-disable-next-line react-hooks/purity -- a server component renders once per request
  const now = Date.now();

  return (
    <ThreadProvider threadId={thread.id} canReply={canReply}>
      <CardsProvider cards={cards} live={live}>
      {thread.themeSongUrl && <ThreadTheme src={thread.themeSongUrl} title={thread.title} />}
      <div className="relative isolate overflow-hidden bg-well">
        {board && (
          <div className="absolute inset-y-0 right-0 hidden w-[36%] [clip-path:polygon(0_0,100%_0,100%_100%,22%_100%)] lg:block" aria-hidden>
            <Image src={board.art} alt="" fill sizes="40vw" className="object-cover opacity-70" />
          </div>
        )}
        <div className="page relative py-8 sm:py-10">
          <div className="lg:max-w-[62%]">
            <Link href={`/boards/${thread.category}`} className="inline-link font-semibold">
              {board?.name}
            </Link>
            <h1 className="display mt-2 text-4xl [overflow-wrap:anywhere] sm:text-6xl">{thread.title}</h1>
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-muted-foreground">
              <span>
                Started by{" "}
                <Link href={`/u/${thread.author.username}`} className="font-semibold text-foreground hover:underline">
                  {thread.author.username}
                </Link>{" "}
                <TimeAgo date={thread.createdAt} />
              </span>
              {thread.setting && <PlaceLine place={thread.setting} />}
              {thread.faction && (
                <Link href={`/factions/${thread.faction.slug}`} className="inline-flex items-center gap-1.5 hover:underline">
                  <span className="size-2.5 rounded-[2px]" style={{ background: thread.faction.color }} aria-hidden />
                  {thread.faction.name}
                </Link>
              )}
              {thread.pinned && (
                <span className="inline-flex items-center gap-1.5">
                  <Pin className="size-4" aria-hidden /> Pinned
                </span>
              )}
              {thread.locked && (
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="size-4" aria-hidden />
                  <a href="#end" className="hover:underline">
                    {ending ? `Locked: ${ENDING[ending].words.toLowerCase()}` : "Locked"}
                  </a>
                </span>
              )}
              {talk > 0 && (
                <PhoneLink href={`/phone/pulse/explore?thread=${thread.id}`} className="inline-flex items-center gap-1.5 hover:underline">
                  <MessagesSquare className="size-4" aria-hidden /> <span className="num">{talk}</span> {talk === 1 ? "post" : "posts"} on Pulse
                </PhoneLink>
              )}
              {opening && opening.status !== "APPROVED" && <StatusTag status={opening.status} />}
            </div>
            {before && (
              <p className="mt-3 flex items-baseline gap-2" data-testid="goes-on-from">
                <CornerDownRight className="size-4 shrink-0 self-center text-muted-foreground" aria-hidden />
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  Goes on from{" "}
                  <Link href={`/threads/${before.id}`} className="inline-link font-semibold">
                    {before.title}
                  </Link>
                </span>
              </p>
            )}
            {!thread.locked && viewer && <TurnStrip mine={parts.filter((p) => p.mine)} threadId={thread.id} />}
            {boss && <BossStrip fight={boss} locked={thread.locked} />}
            {skirmish && <SkirmishStrip fight={skirmish} locked={thread.locked} />}
            {comic.issue && (
              <div className="mt-4">
                <ThreadLine comic={comic} threadId={thread.id} />
              </div>
            )}
            {events.length > 0 && (
              <ul className="mt-4 flex flex-wrap gap-2" aria-label="On the Time Stream">
                {events.map((e) => (
                  <li key={e.id} className="min-w-0">
                    <Link href={`/timeline#event-${e.id}`} className="flex items-center gap-2.5 rounded-md border-l-4 bg-card py-1.5 pr-3.5 pl-3 outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60" style={{ borderColor: e.era.color }} data-testid="thread-event">
                      <History className="size-4.5 shrink-0" aria-hidden />
                      <span className="min-w-0 truncate">
                        <span className="font-bold">{e.era.name}</span>
                        <span className="text-muted-foreground">{e.dateLabel ? `, ${e.dateLabel}` : ""}{e.moderationStatus === "PENDING" ? ", under review" : e.moderationStatus === "DENIED" ? ", needs changes" : ""}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {viewer && (placeable || (comic.offer && wrote)) && (
              <p className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
                {placeable && (
                  <Link href={`/timeline?add=1&thread=${thread.id}`} className="inline-link inline-flex items-center gap-2 font-semibold">
                    <History className="size-4.5" aria-hidden /> Place on timeline
                  </Link>
                )}
                {comic.offer && wrote && <ThreadLine comic={comic} threadId={thread.id} />}
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="page grid grid-cols-1 gap-x-10 gap-y-8 pt-8 pb-16 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <div className="min-w-0 space-y-3">
          {thread.posts.map((post) => (
            <div key={post.id} className="space-y-1.5">
              <Post post={post} now={now} locked={thread.locked} lead={leads.has(post.id)} />
              {post.replies.length > 0 && (
                <div className="space-y-1.5 border-l-4 border-border pl-3 sm:ml-10 sm:pl-5">
                  {post.replies.map((r: ThreadPost) => (
                    <Post key={r.id} post={r} now={now} locked={thread.locked} parentId={post.id} nested />
                  ))}
                </div>
              )}
            </div>
          ))}

          <div className="space-y-6 pt-6">
            {/* Only one fight can be open at a time, so the other two are over when there is a duel, and links to #fight go to the first. */}
            {encounter && <FightPanel encounter={encounter} locked={thread.locked} items={items.map((i) => ({ id: i.itemId, name: i.item.name, value: i.item.value, quantity: i.quantity }))} />}
            {boss && <BossPanel fight={boss} locked={thread.locked} callable={callable} />}
            {skirmish && <SkirmishPanel key={skirmish.id} fight={skirmish} locked={thread.locked} askable={askable} />}
            {thread.locked && (
              <section id="end" aria-label="The end of this thread" className="scroll-mt-24">
                <EndPanel ending={ending} words={thread.lockedHow === "QUIET" ? "Gone quiet" : "Locked"} closing={thread.closing}>
                  <div>
                    <p>
                      {thread.lockedHow === "QUIET" ? (
                        "This thread locked by itself after a week without a reply."
                      ) : (
                        <>
                          Locked{thread.lockedBy && <> by{" "}
                          <Link href={`/u/${thread.lockedBy.username}`} className="font-bold hover:underline">
                            {thread.lockedBy.username}
                          </Link></>}
                          {thread.lockedHow === "STAFF" && ", a moderator"}
                          {thread.lockedAt && <>, <TimeAgo date={thread.lockedAt} /></>}.
                        </>
                      )}{" "}
                      It cannot take new posts.
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">{tally(flat, cast.length)}</p>
                  </div>
                  {next && (
                    <Button asChild variant="gold" className="h-auto min-h-10 max-w-full self-start py-2 whitespace-normal">
                      <Link href={`/threads/${next.id}`}>
                        <span className="min-w-0 [overflow-wrap:anywhere]">Goes on in {next.title}</span> <ArrowRight />
                      </Link>
                    </Button>
                  )}
                  {(reopen.may || (own && ending === "CONTINUED" && !thread.nextId)) && (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                      {own && ending === "CONTINUED" && !thread.nextId && (
                        <Button asChild variant="gold">
                          <Link href={`/threads/new?continues=${thread.id}`}>Start the next part</Link>
                        </Button>
                      )}
                      {reopen.may && <ReopenThread threadId={thread.id} />}
                      {reopen.until && (
                        <span className="text-sm text-muted-foreground">You can do that for {REOPEN_HOURS} hours after you lock it.</span>
                      )}
                    </div>
                  )}
                  {own && !reopen.may && reopen.why && <p className="text-sm text-muted-foreground">{reopen.why}</p>}
                </EndPanel>
              </section>
            )}
            {canReply ? (
              <ReplyBox threadId={thread.id} speakers={speakers} looks={looks} setting={thread.setting} spot={thread.locationPinId} away={away} defaultSpeaker={asked ? asked : last && !last.nobody ? (last.character ? (mine.has(last.character.id) ? last.character.id : first) : null) : board?.inCharacter ? first : null} />
            ) : thread.locked ? null : (
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-md bg-card p-5">
                <p className="text-lg font-semibold">Want to join in?</p>
                <div className="flex gap-2">
                  <Button asChild>
                    <Link href={`/login?next=/threads/${thread.id}`}>Sign in to reply</Link>
                  </Button>
                  <Button asChild variant="outline">
                    <Link href="/register">Create an account</Link>
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>

        <aside className="space-y-8 max-lg:order-first">
          {parts.length > 0 && <CastList cast={parts} threadId={thread.id} locked={thread.locked} />}
          <div className="flex flex-wrap gap-2 lg:flex-col lg:[&_button]:w-full">
            <PlayTheme />
            {speakers.some((s) => !s.isNpc) && opening?.status === "APPROVED" && (
              <Button asChild variant="outline">
                <PhoneLink href={`/phone/pulse/compose?thread=${thread.id}`}>
                  <Smartphone /> Share on Pulse
                </PhoneLink>
              </Button>
            )}
            {quiet && <ChallengeButton threadId={thread.id} mine={speakers} others={others} />}
            {quiet && board?.inCharacter && speakers.length > 0 && (
              <Button asChild variant="outline">
                <Link href={`/skirmishes/new?thread=${thread.id}`}>
                  <Swords /> Team fight
                </Link>
              </Button>
            )}
            <ThreadTools thread={{ id: thread.id, pinned: thread.pinned, themeSongUrl: thread.themeSongUrl, setting: { regionId: thread.locationRegionId, pinId: thread.locationPinId } }} canModerate={mod} canEditTheme={mod || own} canPlace={Boolean(board?.inCharacter || thread.setting) && (mod || (own && !viewer.needsConfirm))} />
            {!thread.locked && (mod || (own && !viewer.needsConfirm)) && (
              <CloseThread thread={{ id: thread.id, title: thread.title }} own={own} staff={mod} story={board?.inCharacter ?? true}>
                <Button variant="outline">
                  <Lock /> {own ? "Lock this thread" : "Lock"}
                </Button>
              </CloseThread>
            )}
          </div>
        </aside>
      </div>
      </CardsProvider>
    </ThreadProvider>
  );
}

/** What a finished story adds up to. */
function tally(posts: ThreadPost[], characters: number) {
  const times = posts.filter((p) => p.status === "APPROVED").map((p) => p.createdAt.getTime());
  const days = times.length > 0 ? Math.max(1, Math.round((Math.max(...times) - Math.min(...times)) / 86_400_000)) : 1;
  return [count(times.length, "post"), characters > 0 && count(characters, "character"), count(days, "day")].filter(Boolean).join(", ") + ".";
}
