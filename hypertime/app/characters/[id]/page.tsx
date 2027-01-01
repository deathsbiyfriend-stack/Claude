import { MessageSquare, Smartphone, Swords } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { z } from "zod";
import { Portrait } from "@/components/avatar";
import { Showcase } from "@/components/cards/showcase";
import { LoadoutEditor, type Wearable } from "@/components/characters/loadout";
import { MoveNpc } from "@/components/admin/npc-desk";
import { NpcTag } from "@/components/characters/npc-tag";
import { DeleteNpc, RestoreNpc } from "@/components/characters/npc-tools";
import { CharacterTeams, DropButton } from "@/components/characters/owner-tools";
import { RankingToggle } from "@/components/characters/ranking-toggle";
import { SetAttributes } from "@/components/characters/set-attributes";
import { Powers } from "@/components/characters/powers";
import { RankUpCard } from "@/components/characters/rank-up";
import { Figure, toLoadout } from "@/components/cosmetics";
import Link from "@/components/link";
import { NemesisAside, NemesisBanner, ThreatSection } from "@/components/nemesis/character";
import { RejectCharacter } from "@/components/moderation/reject-character";
import { ReviewCharacter } from "@/components/moderation/review-character";
import { StatusTag } from "@/components/page-header";
import { RankBadge } from "@/components/rank-badge";
import { ScaleBadge } from "@/components/scale/badge";
import { ScaleSection } from "@/components/scale/section";
import { PhoneLink } from "@/components/shell/phone-button";
import { StatPanels } from "@/components/stat-panels";
import { Story } from "@/components/story";
import { TimeAgo } from "@/components/time-ago";
import { Button } from "@/components/ui/button";
import { abilityEffect, abilityNotes } from "@/lib/ability-text";
import { ATTRIBUTE_KEYS, pickStats, toAttributeKey } from "@/lib/attributes";
import { showcase } from "@/lib/cards/cards";
import { getCharacter } from "@/lib/characters";
import { forStrength, fromBoost } from "@/lib/boosters/purse";
import { db } from "@/lib/db";
import { firstAppearance } from "@/lib/comics/read";
import { nemesisPart } from "@/lib/nemesis/read";
import { inSkirmish } from "@/lib/skirmish/read";
import { beyondPlayers } from "@/lib/scale/rules";
import { daysToRestore, FORUM_NPCS, NPC_CANNOT, restorable } from "@/lib/npcs/limits";
import { phoneOf } from "@/lib/phone/home";
import { readMove } from "@/lib/support";
import { cn } from "@/lib/utils";
import { welcomeAtStake } from "@/lib/forum";
import { History } from "@/components/timeline/history";
import { appearancesOf } from "@/lib/timeline/read";
import { getViewer, isMod } from "@/lib/viewer";

const load = cache(async (id: string) => (z.uuid().safeParse(id).success ? getCharacter(id, await getViewer()) : null));

export async function generateMetadata({ params }: PageProps<"/characters/[id]">): Promise<Metadata> {
  const c = await load((await params).id);
  return c ? { title: c.alias || c.name, description: c.backstory.slice(0, 160), openGraph: c.portraitUrl ? { images: [c.portraitUrl] } : undefined } : {};
}

export default async function CharacterPage({ params }: PageProps<"/characters/[id]">) {
  const viewer = await getViewer();
  const c = await load((await params).id);
  if (!c) notFound();
  const loadout = toLoadout(c.cosmetics);
  const teams = c.memberships.map((m) => m.faction);

  const [looks, posts, inventory, factions, rankItem, power, welcome, appearances, phone, nemesis, first, skirmish] = await Promise.all([
    showcase(c.id),
    db.post.findMany({
      where: { characterId: c.id, moderationStatus: "APPROVED" },
      orderBy: { createdAt: "desc" },
      distinct: ["threadId"],
      take: 5,
      select: { id: true, createdAt: true, thread: { select: { id: true, title: true } } },
    }),
    c.keeps ? db.inventory.findMany({ where: { userId: viewer!.id }, include: { item: true }, orderBy: { createdAt: "asc" } }) : [],
    c.keeps && c.approved ? db.faction.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, color: true } }) : [],
    c.mine && c.approved && !c.isNpc ? db.shopItem.findFirst({ where: { type: "RANK_UP" }, select: { id: true, cost: true, available: true } }) : null,
    c.mine && c.approved && !c.isNpc ? forStrength(viewer!) : 0,
    c.mine && !c.isNpc ? welcomeAtStake(db, c.id) : 0,
    appearancesOf(c.id),
    phoneOf(c.id),
    nemesisPart(c.id, viewer),
    firstAppearance(c.id, viewer),
    inSkirmish(c.id, viewer),
  ]);
  const shown = looks.length > 0;
  const wearables = inventory.filter((i) => ["OUTFIT", "EMBLEM", "WEAPON"].includes(i.item.cosmeticType ?? "")).map((i): Wearable => ({ id: i.itemId, name: i.item.name, type: i.item.cosmeticType as Wearable["type"], design: i.item.design as Record<string, string> }));
  const tokens = inventory.find((i) => i.itemId === rankItem?.id)?.quantity ?? 0;
  const equipped = Object.fromEntries(c.cosmetics.map((x) => [x.type, { id: x.itemId, name: x.item.name, type: x.type, design: x.item.design }])) as Partial<Record<Wearable["type"], Wearable>>;
  const scale = Math.max(40, ...ATTRIBUTE_KEYS.map((k) => c.stats[k])) * 1.08;
  const display = c.alias || c.name;
  const dropped = c.droppedAt !== null;
  const rejectable = isMod(viewer) && (c.isNpc ? c.approved && !c.isSystemNpc : c.claimedAs !== null) && (viewer?.role === "ADMIN" || (!c.mine && c.user.role !== "ADMIN"));
  const tag = c.isNpc && <NpcTag forum={c.isSystemNpc} className="flex h-6 w-fit px-2 text-[0.8125rem]" />;
  const status = dropped ? <StatusTag status="DENIED" label={c.isNpc ? "Deleted" : c.kind === "CANON" ? "Dropped" : "Left the story"} className="bg-muted text-foreground" /> : c.moderationStatus !== "APPROVED" && <StatusTag status={c.moderationStatus} />;
  const reviewable = isMod(viewer) && c.moderationStatus === "PENDING" && !dropped && (!c.mine || viewer?.role === "ADMIN");

  return (
    <>
      {c.isNpc && (
        <aside aria-label="About this NPC" className="border-b-4 border-npc bg-card" data-testid="npc-banner">
          <div className="page flex flex-wrap items-center gap-x-8 gap-y-3 py-4">
            <div className="min-w-0 flex-1 basis-80">
              {dropped ? (
                <>
                  <p className="text-lg font-bold">This NPC has been deleted.</p>
                  <p className="text-muted-foreground">
                    Everything they said stays.{c.keeps && ` ${restorable(daysToRestore(c.droppedAt!))}`}
                    {c.deletion?.byStaff && !isMod(viewer) && " An admin deleted them, so ask the staff if you want them back."}
                  </p>
                  {c.deletion?.reason && <p className="mt-1 [overflow-wrap:anywhere]">{c.deletion.reason}</p>}
                </>
              ) : (
                <>
                  <p className="text-lg font-bold">This is an NPC{c.isSystemNpc ? " of the forum" : ""}, supporting cast for a story.</p>
                  <p className="text-muted-foreground">{c.isSystemNpc ? `${FORUM_NPCS} ${NPC_CANNOT}` : NPC_CANNOT}</p>
                </>
              )}
            </div>
            {dropped && (viewer?.role === "ADMIN" || (c.keeps && !(c.deletion?.byStaff && !isMod(viewer)))) && <RestoreNpc npc={{ id: c.id, name: display, droppedAt: c.droppedAt }} />}
          </div>
        </aside>
      )}
      {nemesis?.isNemesis && !dropped && <NemesisBanner part={nemesis} character={{ id: c.id, name: display }} />}
      <section className="bg-well">
        <div className={cn("page grid grid-cols-1 gap-x-12 gap-y-8 py-10 md:grid-cols-[17rem_minmax(0,1fr)]", shown ? "lg:grid-cols-[22.5rem_minmax(0,1fr)]" : "lg:grid-cols-[20rem_minmax(0,1fr)]")}>
          {shown && <Showcase looks={looks} />}
          <div className={shown ? "flex items-center gap-4 md:hidden" : "max-md:flex max-md:items-end max-md:gap-5"}>
            {!shown && <Portrait src={c.portraitUrl} name={display} loadout={loadout} preload className="w-36 md:w-full" sizes="(min-width: 1024px) 320px, (min-width: 768px) 272px, 144px" />}
            <div className={cn("md:hidden", shown ? "flex flex-wrap gap-3" : "space-y-2")}>
              <RankBadge rank={c.stats.rank} />
              <ScaleBadge scale={c.stats.scale} />
              {tag}
              {status}
            </div>
          </div>

          <div className="flex min-w-0 flex-col">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <h1 className="display text-5xl [overflow-wrap:anywhere] sm:text-7xl">{display}</h1>
                <p className="mt-2 text-lg text-muted-foreground">
                  {[c.alias && c.name, c.species].filter(Boolean).join(", ")}
                  {(c.alias || c.species) && ". "}
                  {c.isSystemNpc ? (
                    "One of the forum’s NPCs."
                  ) : (
                    <>
                      {!c.isNpc && c.kind === "ORIGINAL" && "Original character. "}
                      {c.isNpc ? "Owned by" : dropped ? "Was played by" : "Played by"}{" "}
                      <Link href={`/u/${c.user.username}`} className="font-semibold text-foreground hover:underline">
                        {c.user.username}
                      </Link>
                      .
                    </>
                  )}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {rejectable && <RejectCharacter character={{ id: c.id, name: display }} player={c.user.username} npc={c.isNpc} />}
                {viewer?.role === "ADMIN" && c.isNpc && !dropped && <MoveNpc npc={{ id: c.id, name: display, forum: c.isSystemNpc, player: c.user.username }} />}
                {viewer?.role === "ADMIN" && !c.isNpc && !dropped && <SetAttributes character={{ id: c.id, name: display, stats: pickStats(c.stats), fighting: c.fighting }} />}
                {viewer?.role === "ADMIN" && !dropped && <RankingToggle character={{ id: c.id, name: display, unranked: c.unranked }} />}
                {c.keeps && !dropped && (
                  <Button asChild variant="gold">
                    <Link href={`/characters/${c.id}/card`}>{shown ? "Change their card" : "Design their card"}</Link>
                  </Button>
                )}
                {c.keeps && !dropped && (
                  <Button asChild variant="outline">
                    <Link href={`/characters/${c.id}/edit`}>{c.moderationStatus === "DENIED" ? "Make changes" : "Edit sheet"}</Link>
                  </Button>
                )}
                {!c.mine && phone && viewer && (
                  <Button asChild variant="outline">
                    <PhoneLink href={`/phone/messages/new?to=${phone.handle}`}>
                      <MessageSquare /> Message
                    </PhoneLink>
                  </Button>
                )}
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2.5">
              <span className="hidden items-center gap-2 md:flex">
                <RankBadge rank={c.stats.rank} />
                <ScaleBadge scale={c.stats.scale} />
                {tag}
                {status}
              </span>
              {c.place && (
                <Link href="/roster" className="hover:underline">
                  <span className="num font-bold">#{c.place}</span> in the ranking
                </Link>
              )}
              {c.record.upsets > 0 && (
                <span title="Fights won against somebody at least a whole step bigger" data-testid="upsets">
                  <span className="num font-bold">{c.record.upsets}</span> {c.record.upsets === 1 ? "upset" : "upsets"}
                </span>
              )}
              {c.approved && c.unranked && (
                <Link href="/roster#beyond" className="font-bold hover:underline">
                  Beyond the ranking
                </Link>
              )}
              {phone && (
                <PhoneLink href={`/phone/pulse/${phone.handle}`} className="inline-flex min-w-0 items-center gap-1.5 hover:underline" title="On Pulse">
                  <Smartphone className="size-4.5 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="truncate font-semibold">@{phone.handle}</span>
                </PhoneLink>
              )}
              {first && (
                <Link href={`/comics/runs/${first.runId}/read?issue=${first.number}`} className="cx-first" data-testid="first-appearance">
                  <b>1st appearance</b>
                  <span className="min-w-0 truncate">
                    {first.runTitle} #{first.number}
                  </span>
                </Link>
              )}
              {skirmish && (
                <Link href={`/threads/${skirmish.threadId}#fight`} className="sk-now" title={`${skirmish.title}, round ${skirmish.round}`} data-testid="in-skirmish">
                  <Swords aria-hidden /> In a skirmish
                </Link>
              )}
              {c.record.wins + c.record.losses > 0 && (
                <span>
                  <span className="num font-bold">{c.record.wins}</span> won, <span className="num font-bold">{c.record.losses}</span> lost
                </span>
              )}
              {c.skirmishWins + c.skirmishLosses > 0 && (
                <Link href="/skirmishes" className="hover:underline" data-testid="skirmish-record">
                  Skirmishes: <span className="num font-bold">{c.skirmishWins}</span> won, <span className="num font-bold">{c.skirmishLosses}</span> lost
                </Link>
              )}
              {teams.map((t, i) => (
                <Link key={t.id} href={`/factions/${t.slug}`} className={cn("inline-flex items-center gap-2 hover:underline", i === 0 ? "font-bold" : "text-muted-foreground")}>
                  <span className="size-3 rounded-[2px]" style={{ background: t.color }} aria-hidden />
                  {t.name}
                </Link>
              ))}
            </div>

            {c.modComment && c.moderationStatus !== "APPROVED" && !dropped && (
              <div className="mt-5 max-w-2xl rounded-md border border-gold/60 bg-gold/10 px-4 py-3">
                <p className="font-bold">What the moderator said</p>
                <p className="mt-1 whitespace-pre-line">{c.modComment}</p>
              </div>
            )}

            <div className={shown ? "mt-8" : "mt-8 md:mt-auto md:pt-8"}>
              <StatPanels stats={c.stats} scale={scale} height={shown ? "h-44 sm:h-60 lg:h-88" : "h-44 sm:h-60"} />
              <dl className="mt-6 flex flex-wrap gap-x-10 gap-y-3 border-t pt-4">
                {[
                  ["Total", c.stats.total],
                  ["Might", c.stats.might],
                  ["HP", c.hp],
                  ["Energy pool", c.energyPool],
                  ["Attack bonus", `+${c.rank.attackBonus}`],
                ].map(([label, value]) => (
                  <div key={label} className="flex items-baseline gap-2.5">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="num text-xl font-extrabold">{value}</dd>
                  </div>
                ))}
                {c.nextRank && c.approved && !c.isNpc && (
                  <div className="flex items-baseline gap-2.5">
                    <dt className="text-muted-foreground">Next rank</dt>
                    <dd className="text-xl font-extrabold">{c.nextRank.rankName}</dd>
                  </div>
                )}
              </dl>
            </div>
          </div>
        </div>
      </section>

      <div className="page grid grid-cols-1 gap-x-14 gap-y-12 pt-10 pb-16 lg:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="min-w-0 space-y-12">
          {reviewable && (
            <section className="rounded-md border-2 border-gold bg-card p-5">
              <h2 className="mb-4 text-2xl">Review this sheet</h2>
              <ReviewCharacter id={c.id} name={display} />
            </section>
          )}
          <section>
            <h2 className="mb-4 text-3xl">Story so far</h2>
            <Story>{c.backstory}</Story>
          </section>
          <History title="Appearances" events={appearances} all={`/timeline?character=${c.id}`} />
          {nemesis && !dropped && <ThreatSection part={nemesis} />}
          {c.keeps && !dropped && (
            <section>
              <h2 className="mb-4 text-3xl">Loadout</h2>
              <LoadoutEditor characterId={c.id} owned={wearables} initial={equipped} />
            </section>
          )}
        </div>

        <aside className="space-y-10">
          <section>
            <h2 className="mb-3 text-3xl">Abilities</h2>
            {c.abilities.length === 0 ? (
              <p className="text-muted-foreground">None on the sheet.</p>
            ) : (
              <ul className="space-y-1.5">
                {c.abilities.map((row) => ({ ...row, ...readMove(row) })).map((a) => (
                  <li key={a.id} className="rounded-md bg-card p-4">
                    <h3 className="text-xl leading-tight">{a.name}</h3>
                    <p className="mt-1 text-sm font-semibold text-gold-ink">{abilityEffect({ ...a, attribute: toAttributeKey(a.attribute) })}</p>
                    {abilityNotes(a).map((note) => (
                      <p key={note} className="mt-1 text-sm">
                        {note}
                      </p>
                    ))}
                    <p className="mt-2 text-[0.9375rem] text-muted-foreground">{a.description}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <ScaleSection
            character={{ id: c.id, name: display, scale: c.stats.scale, restraint: c.restraint, usual: c.usual, ask: c.scaleAsk }}
            place={c.stepPlace}
            can={{
              ask: c.mine && c.approved && !dropped && !c.isSystemNpc && !beyondPlayers(c.stats.scale),
              restrain: c.keeps && c.approved && !dropped,
              set: isMod(viewer) && !dropped && (viewer?.role === "ADMIN" || ((!c.mine || c.isSystemNpc) && !beyondPlayers(c.stats.scale))),
              decide: isMod(viewer) && (!c.mine || viewer?.role === "ADMIN"),
              admin: viewer?.role === "ADMIN",
            }}
          />

          <Powers character={c} canAsk={c.mine && c.approved && !c.isNpc} staff={isMod(viewer)} />

          {rankItem && (rankItem.available || tokens > 0) && <RankUpCard item={{ ...rankItem, held: tokens }} coins={power} boosted={viewer && power < viewer.coins ? fromBoost(viewer) : 0} character={{ id: c.id, name: display, portraitUrl: c.portraitUrl, loadout, stats: c.stats, rank: c.stats.rank, fighting: c.fighting }} />}
          {c.keeps && c.approved && <CharacterTeams characterId={c.id} name={display} factions={factions} current={teams.map((t) => t.id)} />}

          {nemesis && <NemesisAside part={nemesis} character={{ id: c.id, name: display }} can={c.mine && c.approved && !dropped && !c.isSystemNpc} />}

          {(!c.keeps || dropped) && c.cosmetics.length > 0 && (
            <section>
              <h2 className="mb-3 text-3xl">Loadout</h2>
              <div className="flex items-end gap-5 rounded-md bg-card p-4">
                <Figure loadout={loadout} className="h-48 w-36 shrink-0" />
                <ul className="space-y-1 pb-2">
                  {c.cosmetics.map((x) => (
                    <li key={x.id}>{x.item.name}</li>
                  ))}
                </ul>
              </div>
            </section>
          )}

          {posts.length > 0 && (
            <section>
              <h2 className="mb-3 text-3xl">Seen in</h2>
              <ul className="space-y-3">
                {posts.map((p) => (
                  <li key={p.id}>
                    <Link href={`/threads/${p.thread.id}#post-${p.id}`} className="font-semibold text-link hover:underline">
                      {p.thread.title}
                    </Link>
                    <TimeAgo date={p.createdAt} className="block text-sm text-muted-foreground" />
                  </li>
                ))}
              </ul>
            </section>
          )}
          {c.isNpc && !dropped && (c.keeps || viewer?.role === "ADMIN") && <DeleteNpc npc={{ id: c.id, name: display }} />}
          {c.mine && !c.isNpc && !dropped && <DropButton characterId={c.id} name={display} original={c.kind === "ORIGINAL"} tokenSpent={c.tokenSpent} claimed={c.claimedAs !== null} played={c.played} welcome={welcome} />}
        </aside>
      </div>
    </>
  );
}
