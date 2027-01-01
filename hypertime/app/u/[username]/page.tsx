import { Pencil } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Portrait } from "@/components/avatar";
import { PatronRibbon } from "@/components/boosters/ribbon";
import { BoosterMark } from "@/components/boosters/mark";
import { Coin, CoinSplit } from "@/components/coins";
import { CosmeticPreview, toLoadout } from "@/components/cosmetics";
import Link from "@/components/link";
import { CastGrid } from "@/components/characters/cast-grid";
import { EmptyState, StatusTag } from "@/components/page-header";
import { BanButton, LiftBanButton } from "@/components/moderation/ban-tools";
import { Awards } from "@/components/comics/award";
import { Rack, RunSlot } from "@/components/comics/rack";
import { TakeDownBanner } from "@/components/moderation/banner-tools";
import { SkinPicture } from "@/components/phone/skin-picture";
import { TrophyWall } from "@/components/nemesis/character";
import { ProfileCover } from "@/components/profile/cover";
import { accentProps, Backdrop, ProfileHeading } from "@/components/profile/look";
import { Scene } from "@/components/profile/scene";
import { ProfileSong } from "@/components/profile-song";
import { RankBadge } from "@/components/rank-badge";
import { BannerButton } from "@/components/shop/banner-button";
import { Spending } from "@/components/shop/spending";
import { ScaleBadge } from "@/components/scale/badge";
import { StatStrip } from "@/components/stat-panels";
import { TimeAgo } from "@/components/time-ago";
import { Button } from "@/components/ui/button";
import { cardsFor } from "@/lib/cards/cards";
import { itemName, piecesLent } from "@/lib/cards/catalog";
import { banLength, whyNotBan } from "@/lib/ban-rules";
import { comicsOf } from "@/lib/comics/around";
import { skinOf } from "@/lib/phone/skins";
import { trophyWall } from "@/lib/nemesis/rewards";
import { splitOf } from "@/lib/boosters/purse";
import { getProfile } from "@/lib/profile";
import { isScene } from "@/lib/scenes";
import { sharedScale } from "@/lib/stats";
import { getViewer, isMod } from "@/lib/viewer";

const load = cache(async (username: string) => getProfile(decodeURIComponent(username), await getViewer()));

export async function generateMetadata({ params }: PageProps<"/u/[username]">): Promise<Metadata> {
  const user = await load((await params).username);
  return user ? { title: user.username } : {};
}

/** "one, two and three" */
const joined = (names: string[]) => new Intl.ListFormat("en-GB", { type: "conjunction" }).format(names);
const ROLE = { USER: null, MODERATOR: "Moderator", ADMIN: "Admin" };

export default async function ProfilePage({ params }: PageProps<"/u/[username]">) {
  const user = await load((await params).username);
  if (!user) notFound();
  const viewer = await getViewer();
  // Only for themselves: what somebody was given for a boost is nobody else’s business.
  const [cast, trophies, comics, split] = await Promise.all([cardsFor(user.npcs.map((c) => c.id), viewer), trophyWall(user.id), comicsOf(user.id, viewer), user.mine && viewer ? splitOf(viewer) : null]);
  const canBan = viewer !== null && whyNotBan(viewer, user) === null;
  const past = user.pastBans > 0 && `Banned ${user.pastBans === 1 ? "once" : `${user.pastBans} times`} before.`;
  const scale = sharedScale(user.characters.map((c) => c.stats));
  const since = new Intl.DateTimeFormat("en", { month: "long", year: "numeric" }).format(user.createdAt);

  return (
    <div className="@container relative isolate min-h-[calc(100dvh-4rem)] bg-background" {...accentProps(user.style.accent)}>
      <Backdrop pattern={user.style.backdrop} className="-z-10" />
      <ProfileCover banner={user.banner} scene={user.scene?.scene} accent={user.style.accent} preload />
      <div className="page pb-16">
        <ProfileHeading
          user={user}
          look={user.style}
          below={
            <p className="mt-2 text-muted-foreground">
              {ROLE[user.role] && <span className="font-bold text-gold-ink">{ROLE[user.role]}. </span>}
              Joined {since}
            </p>
          }
        >
          <dl className="flex items-start gap-8">
            <div>
              <dt className="text-sm text-muted-foreground">Posts</dt>
              <dd className="num text-3xl leading-none font-extrabold">{user._count.posts}</dd>
            </div>
            {user.skirmishWins + user.skirmishLosses > 0 && (
              <div data-testid="skirmish-record">
                <dt className="text-sm text-muted-foreground">Skirmishes</dt>
                <dd className="text-3xl leading-none font-extrabold whitespace-nowrap" aria-label={`${user.skirmishWins} won, ${user.skirmishLosses} lost`}>
                  <span className="num">{user.skirmishWins}</span>
                  <span className="text-lg"> W</span> <span className="num">{user.skirmishLosses}</span>
                  <span className="text-lg"> L</span>
                </dd>
              </div>
            )}
            <div>
              <dt className="text-sm text-muted-foreground">Coins</dt>
              <dd className="flex items-center gap-1.5 text-3xl leading-none font-extrabold">
                <Coin className="size-6" />
                {/* Somebody who owes coins does not have to show it to everyone. */}
                <span className="num">{(user.insider ? user.coins : Math.max(0, user.coins)).toLocaleString("en-US")}</span>
              </dd>
              {split && (
                <dd className="mt-2 text-sm">
                  <CoinSplit split={split} />
                </dd>
              )}
            </div>
          </dl>
          {user.mine && (
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="gold">
                <Link href="/settings/profile">Customize</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/settings">Edit profile</Link>
              </Button>
            </div>
          )}
          {isMod(viewer) && !user.mine && user.banner?.custom && <TakeDownBanner player={{ id: user.id, username: user.username }} />}
          {canBan && !user.ban && <BanButton player={{ id: user.id, username: user.username }} />}
        </ProfileHeading>

        {user.mine && user.coins < 0 && (
          <p className="mt-6 max-w-[62ch] rounded-md bg-card px-4 py-3">
            You owe <strong className="num">{(-user.coins).toLocaleString("en-US")}</strong> coins, from posts that are gone or shorter now. What you earn next pays that off first.
          </p>
        )}

        {/* Only moderators get this far: nobody else is sent the ban. */}
        {user.ban ? (
          <div className="mt-8 flex flex-wrap items-center justify-between gap-x-8 gap-y-3 rounded-md border border-crimson bg-crimson/12 px-4 py-3">
            <div className="min-w-0 flex-1 basis-72">
              <p className="font-bold">
                Banned {banLength(user.ban.until)}
                {user.ban.by && ` by ${user.ban.by.username}`}
              </p>
              <p className="[overflow-wrap:anywhere]">{user.ban.reason}</p>
              {past && <p className="text-sm">{past}</p>}
            </div>
            {canBan && <LiftBanButton player={{ id: user.id, username: user.username }} />}
          </div>
        ) : (
          past && <p className="mt-6 text-muted-foreground">{past} Only moderators see this.</p>
        )}

        <div className="mt-10 grid grid-cols-1 gap-x-14 gap-y-12 lg:grid-cols-[minmax(0,1fr)_21rem]">
          <div className="min-w-0 space-y-12">
            {(user.bio || user.boosterTier > 0) && (
              <div className="space-y-6">
                {user.bio && <p className="max-w-[62ch] font-prose text-lg leading-relaxed whitespace-pre-line">{user.bio}</p>}
                <PatronRibbon tier={user.boosterTier} since={user.boosterSince} />
              </div>
            )}
            <section>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-3xl">Characters</h2>
                {user.mine && (
                  <Button asChild variant="gold">
                    <Link href="/characters/new">New character</Link>
                  </Button>
                )}
              </div>
              {user.characters.length === 0 ? (
                <EmptyState title={user.mine ? "You have no characters yet" : "No approved characters yet"}>{user.mine ? "Create one to post in character, join a faction and fight." : undefined}</EmptyState>
              ) : (
                <ul className="space-y-1.5">
                  {user.characters.map((c) => (
                    <li key={c.id} className="group relative flex overflow-hidden rounded-md bg-card transition-colors focus-within:bg-accent hover:bg-accent">
                      <Portrait src={c.portraitUrl} name={c.name} loadout={toLoadout(c.cosmetics)} className="w-24 shrink-0 rounded-none sm:w-28" sizes="112px" />
                      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-8 gap-y-3 p-4 sm:px-6">
                        <div className="min-w-0 flex-1 basis-52">
                          <h3 className="text-2xl leading-tight [overflow-wrap:anywhere]">
                            <Link href={`/characters/${c.id}`} className="outline-none after:absolute after:inset-0 after:rounded-md focus-visible:after:ring-3 focus-visible:after:ring-ring focus-visible:after:ring-inset">
                              {c.alias || c.name}
                            </Link>
                          </h3>
                          {c.alias && <p className="text-muted-foreground">{c.name}</p>}
                          {!c.approved && (
                            <div className="mt-2 space-y-1.5">
                              <StatusTag status={c.moderationStatus} />
                              {c.modComment && <p className="line-clamp-2 text-sm">{c.modComment}</p>}
                            </div>
                          )}
                        </div>
                        {c.stats && (
                          <div className="flex items-center gap-6">
                            <StatStrip stats={c.stats} scale={scale} />
                            <div className="w-28 space-y-1.5">
                              <RankBadge rank={c.stats.rank} />
                              <ScaleBadge scale={c.stats.scale} />
                              <p className="text-sm">
                                <span className="num font-extrabold">{c.stats.total}</span> points{c.place && <span className="num text-muted-foreground">, #{c.place}</span>}
                              </p>
                            </div>
                          </div>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            {(user.npcs.length > 0 || (user.mine && user.characters.some((c) => c.approved))) && (
              <section id="npcs" className="scroll-mt-24">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-3xl">NPCs</h2>
                  {user.mine && (
                    <Button asChild variant="outline">
                      <Link href="/me/npcs">Your NPCs</Link>
                    </Button>
                  )}
                </div>
                {user.npcs.length === 0 ? (
                  <EmptyState
                    title="No NPCs yet"
                    action={
                      <Button asChild variant="gold">
                        <Link href="/characters/new?npc=1">New NPC</Link>
                      </Button>
                    }
                  >
                    Create supporting cast for your stories: a butler, an informant, a villain&rsquo;s right hand.
                  </EmptyState>
                ) : (
                  <CastGrid
                    cast={user.npcs.flatMap((c) =>
                      cast[c.id]
                        ? [
                            {
                              view: cast[c.id],
                              under: user.mine && (
                                <Button asChild variant="outline">
                                  <Link href={`/characters/${c.id}/edit`} aria-label={`Edit ${c.alias || c.name}`}>
                                    <Pencil /> Edit
                                  </Link>
                                </Button>
                              ),
                            },
                          ]
                        : [],
                    )}
                  />
                )}
              </section>
            )}
            {comics.runs.length + comics.awards.length > 0 && (
              <section id="comics" className="scroll-mt-24">
                <h2 className="mb-4 text-3xl">On the comic rack</h2>
                {comics.awards.length > 0 && (
                  <div className={comics.runs.length > 0 ? "mb-8" : undefined}>
                    <Awards awards={comics.awards} />
                  </div>
                )}
                {comics.runs.length > 0 && (
                  <Rack few>
                    {comics.runs.map((r) => (
                      <RunSlot key={r.id} run={r} />
                    ))}
                  </Rack>
                )}
              </section>
            )}
            {trophies.length > 0 && (
              <section id="trophies" className="scroll-mt-24">
                <h2 className="mb-4 text-3xl">From boss fights</h2>
                <TrophyWall trophies={trophies} />
              </section>
            )}
            <section>
              <h2 className="mb-4 text-3xl">Recent posts</h2>
              {user.posts.length === 0 ? (
                <p className="text-lg text-muted-foreground">Nothing posted yet.</p>
              ) : (
                <ul className="divide-y border-y">
                  {user.posts.map((p) => (
                    <li key={p.id} className="flex items-baseline justify-between gap-5 py-3">
                      <p className="min-w-0">
                        <Link href={`/threads/${p.thread.id}#post-${p.id}`} className="font-bold hover:underline">
                          {p.thread.title}
                        </Link>
                        <span className="text-muted-foreground">
                          {p.kind === "COMBAT" ? ", a turn" : p.isOpening ? ", started" : ", a reply"}
                          {p.character ? ` as ${p.character.alias || p.character.name}` : p.characterGone && " as somebody nobody remembers"}
                        </span>
                      </p>
                      <TimeAgo date={p.createdAt} className="shrink-0 text-sm text-muted-foreground" />
                    </li>
                  ))}
                </ul>
              )}
            </section>
            {user.bought && (
              <section id="spending" className="scroll-mt-24">
                <h2 className="mb-4 text-3xl">What you spent</h2>
                <Spending {...user.bought} />
              </section>
            )}
          </div>

          <aside className="space-y-10">
            {user.themeSongUrl && <ProfileSong key={user.themeSongUrl} src={user.themeSongUrl} username={user.username} />}
            {user.mine && (
              <>
                <section>
                  <h2 className="mb-3 text-3xl">Inventory</h2>
                  {user.boosterTier > 0 && (
                    <p className="mb-3 flex items-start gap-2.5">
                      <BoosterMark tier={user.boosterTier} className="mt-0.5" />
                      <span className="min-w-0">
                        {joined(piecesLent(user.boosterTier).map(itemName))} are lent to you while you boost.{" "}
                        <Link className="inline-link" href="/boost">
                          Your perks
                        </Link>
                      </span>
                    </p>
                  )}
                  {user.inventory.length === 0 ? (
                    <p className="text-muted-foreground">
                      Empty. The{" "}
                      <Link className="inline-link" href="/shop">
                        shop
                      </Link>{" "}
                      is open.
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {user.inventory.map((i) => {
                        const design = i.item.design as { art?: string; position?: string; scene?: string; skin?: string; finish?: string };
                        const art = i.art ?? design.art;
                        return (
                          <li key={i.id} className="flex min-h-14 items-center gap-3 rounded-md bg-card px-3 py-2">
                            {i.item.cosmeticType === "BANNER" ? (
                              <span className="relative h-10 w-16 shrink-0 overflow-hidden rounded-sm bg-well">
                                {art && <Image src={art} alt="" fill sizes="64px" className="object-cover" style={{ objectPosition: design.position }} />}
                              </span>
                            ) : i.item.cosmeticType === "SCENE" ? (
                              <span className="relative h-10 w-16 shrink-0 overflow-hidden rounded-sm">{isScene(design.scene) && <Scene scene={design.scene} accent={user.style.accent} />}</span>
                            ) : (
                              i.item.cosmeticType === "PHONE" ? (
                                <span className="flex w-10 shrink-0 justify-center text-[0.26rem]">{skinOf(design.skin) && <SkinPicture skin={skinOf(design.skin)!} dark />}</span>
                              ) : i.item.cosmeticType === "COMIC" ? (
                                <span className="cx-print w-7 shrink-0 bg-linear-to-br from-[#1f5fae] to-[#d1242b]" data-finish={design.finish} aria-hidden />
                              ) : i.item.cosmeticType && (
                                <span className="flex w-10 shrink-0 justify-center">
                                  <CosmeticPreview type={i.item.cosmeticType} design={i.item.design} className="h-10 w-auto" />
                                </span>
                              )
                            )}
                            <span className="min-w-0 flex-1 leading-tight font-semibold">{i.item.name}</span>
                            {i.item.cosmeticType === "BANNER" && !art ? (
                              <Button asChild variant="outline">
                                <Link href="/shop#banners">Add a picture</Link>
                              </Button>
                            ) : i.item.cosmeticType === "BANNER" ? (
                              <BannerButton itemId={i.itemId} name={i.item.name} equipped={i.equipped} />
                            ) : i.item.cosmeticType === "SCENE" ? (
                              <BannerButton itemId={i.itemId} name={i.item.name} equipped={i.equipped} kind="Scene" />
                            ) : i.item.cosmeticType === "PHONE" ? (
                              <Button asChild variant="outline">
                                <Link href="/phone/settings">Use it</Link>
                              </Button>
                            ) : i.item.cosmeticType === "COMIC" ? (
                              <Button asChild variant="outline">
                                <Link href="/me/shelf">Use it</Link>
                              </Button>
                            ) : !i.item.cosmeticType && <span className="num font-bold">×{i.quantity}</span>}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
                {user.ledger.length > 0 && (
                  <section>
                    <h2 className="mb-3 text-3xl">Coins in and out</h2>
                    <ul className="space-y-1.5">
                      {user.ledger.map((t) => (
                        <li key={t.id} className="flex items-baseline justify-between gap-4">
                          <span className="min-w-0 truncate text-muted-foreground">{t.reason}</span>
                          <span className={`num shrink-0 font-bold ${t.amount > 0 ? "text-good" : ""}`}>
                            {t.amount > 0 ? "+" : "−"}
                            {Math.abs(t.amount)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
