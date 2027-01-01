import { ArrowDown, Check, Clapperboard, FlaskConical, HeartPulse, ImagePlus, PenLine, ShieldCheck, ShieldPlus, UserPlus } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import type { ReactNode } from "react";
import { BLUR } from "@/components/avatar";
import { CardWindow, type OnSale } from "@/components/cards/show-window";
import { CanonSlots } from "@/components/characters/canon-slots";
import { RankUpCard } from "@/components/characters/rank-up";
import { Coin, CoinSplit } from "@/components/coins";
import { toLoadout } from "@/components/cosmetics";
import Link from "@/components/link";
import { SkinPicture } from "@/components/phone/skin-picture";
import { Scene } from "@/components/profile/scene";
import { PageHeader } from "@/components/page-header";
import { RankInsignia } from "@/components/rank-badge";
import { BannerButton } from "@/components/shop/banner-button";
import { BuyButton } from "@/components/shop/buy-button";
import { CustomBanner } from "@/components/shop/custom-banner";
import { FinishWindow } from "@/components/shop/finish-window";
import { FontWindow } from "@/components/shop/font-window";
import { ResistanceButton } from "@/components/shop/resistance-dialog";
import { StrengthNote } from "@/components/shop/strength-note";
import { TrainingButton } from "@/components/shop/training-dialog";
import { Wardrobe } from "@/components/shop/wardrobe";
import { Button } from "@/components/ui/button";
import { pickStats } from "@/lib/attributes";
import { priceFor } from "@/lib/boosters/perks";
import { forStrength, fromBoost, splitOf } from "@/lib/boosters/purse";
import { readSwitches, topTier } from "@/lib/boosters/state";
import { cardsFor } from "@/lib/cards/cards";
import { PART_KEYS, pieceOf } from "@/lib/cards/catalog";
import { STAND_IN } from "@/lib/cards/view";
import { allowance } from "@/lib/characters";
import { db } from "@/lib/db";
import { getRanks, MILESTONE_REPLIES, onSaleTo, REWARDS } from "@/lib/economy";
import { WRITING_PAY } from "@/lib/writing-coins";
import { fontOf, FONTS, PAID_FONTS } from "@/lib/fonts";
import { coverForShow } from "@/lib/comics/covers";
import { finishOf } from "@/lib/comics/finishes";
import { skinOf } from "@/lib/phone/skins";
import { priceAtRank } from "@/lib/pricing";
import { readResistances, readWeaknesses } from "@/lib/powers";
import { REFUNDS } from "@/lib/refunds";
import { RULES } from "@/lib/rules";
import { isScene } from "@/lib/scenes";
import { getRank } from "@/lib/stats";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Shop" };

export default async function ShopPage() {
  const viewer = await getViewer();
  const [items, held, allowed, characters, ranks, power, switches, split] = await Promise.all([
    db.shopItem.findMany({ where: { available: true, ...onSaleTo(viewer) }, orderBy: [{ cost: "asc" }, { name: "asc" }] }),
    viewer ? db.inventory.findMany({ where: { userId: viewer.id }, select: { itemId: true, quantity: true, equipped: true, art: true } }) : [],
    viewer ? allowance(db, viewer.id) : null,
    viewer
      ? db.character.findMany({ where: { userId: viewer.id, approved: true, isNpc: false, stats: { isNot: null } }, orderBy: { stats: { total: "desc" } }, include: { stats: true, cosmetics: { select: { type: true, item: { select: { design: true } } } }, combatants: { where: { encounter: { status: "ACTIVE" } }, take: 1, select: { id: true } } } })
      : [],
    getRanks(),
    viewer ? forStrength(viewer) : 0,
    readSwitches(),
    viewer && splitOf(viewer),
  ]);
  const tier = viewer?.boosterTier ?? 0;
  const soon = (d: Date | null) => (d && d > new Date() ? d.toLocaleDateString("en", { day: "numeric", month: "long", timeZone: "UTC" }) : undefined);
  const mine = new Map(held.map((h) => [h.itemId, h]));
  const token = await db.shopItem.findFirst({ where: { type: "RANK_UP" }, select: { id: true, cost: true, available: true } });
  const tokens = token ? (mine.get(token.id)?.quantity ?? 0) : 0;
  const raise = token && viewer && characters.length > 0 && (token.available || tokens > 0);
  const custom = items.find((i) => i.sku === "custom-banner");
  const banners = items.filter((i) => i.cosmeticType === "BANNER" && i !== custom);
  const scenes = items.filter((i) => i.cosmeticType === "SCENE");
  const canonSlot = items.find((i) => i.type === "CANON_SLOT");
  const ocToken = items.find((i) => i.type === "OC_TOKEN");
  const pieces = items.flatMap((i): OnSale[] => {
    const { part, key } = (i.cosmeticType === "CARD" ? i.design : {}) as { part?: string; key?: string };
    const piece = PART_KEYS.find((p) => p === part);
    return piece && key && pieceOf(piece, key) ? [{ id: i.id, name: i.name, cost: priceFor(i, tier), full: tier > 0 ? i.cost : undefined, early: soon(i.earlyUntil), part: piece, key, owned: mine.has(i.id) }] : [];
  });
  const phones = items.flatMap((i) => {
    const skin = i.cosmeticType === "PHONE" ? skinOf((i.design as { skin?: string }).skin) : undefined;
    return skin ? [{ item: i, skin }] : [];
  });
  const finishes = items.flatMap((i) => {
    const finish = i.cosmeticType === "COMIC" ? finishOf((i.design as { finish?: string }).finish) : undefined;
    return finish ? [{ id: i.id, name: i.name, cost: i.cost, finish, owned: mine.has(i.id) }] : [];
  });
  const sample = finishes.length > 0 ? await coverForShow(viewer) : null;
  const fonts = items.flatMap((i) => {
    const font = i.cosmeticType === "FONT" ? fontOf((i.design as { font?: string }).font) : undefined;
    return font ? [{ id: i.id, name: i.name, cost: i.cost, font: font.key, owned: mine.has(i.id) }] : [];
  });
  // Somebody can play two Green Lanterns, and has to see which one they are paying for.
  const called = (c: { name: string; alias: string | null }) => (c.alias && characters.filter((x) => x.alias === c.alias).length > 1 ? `${c.alias} (${c.name})` : c.alias || c.name);
  // The decorations are shown on their own strongest character, or on a stand-in for guests.
  const model = (characters[0] && (await cardsFor([characters[0].id], viewer))[characters[0].id]) || STAND_IN;
  const signIn = (
    <Button asChild variant="gold">
      <Link href="/login?next=/shop">Sign in to buy</Link>
    </Button>
  );

  return (
    <div className="page pb-16">
      <PageHeader
        title="Shop"
        actions={
          viewer && (
            <div>
              <p className="flex items-center gap-2.5 text-lg">
                <Coin className="size-8" />
                <span className="num text-4xl font-extrabold">{viewer.coins.toLocaleString("en-US")}</span>
                <span className="text-muted-foreground">coins</span>
              </p>
              {split && (
                <>
                  <CoinSplit split={split} className="mt-2" />
                  <p className="mt-1.5 max-w-xs text-sm text-muted-foreground">Coins from boosting buy everything except ranks, training, resistances and healing.</p>
                </>
              )}
            </div>
          )
        }
      >
        Coins come from playing: {REWARDS.characterApproved} for an approved character, {REWARDS.postApproved} for each post and {WRITING_PAY.coins} more for every {WRITING_PAY.every} characters in it, {REWARDS.threadMilestone} when a thread you started reaches {MILESTONE_REPLIES} replies, and {REWARDS.invited} for everybody you bring to our Discord server.{" "}
        {viewer ? (
          <>
            Changed your mind about something? For {REFUNDS.fullDays} days you get everything back, on{" "}
            <Link className="inline-link" href={`/u/${viewer.username}#spending`}>
              your profile
            </Link>
            .
          </>
        ) : (
          `Changed your mind about something? For ${REFUNDS.fullDays} days you get everything back.`
        )}
      </PageHeader>
      {viewer && viewer.coins < 0 && (
        <p className="mb-10 max-w-3xl rounded-md bg-card px-4 py-3">
          You owe <strong className="num">{(-viewer.coins).toLocaleString("en-US")}</strong> coins, from posts that are gone or shorter now. What you earn next pays that off first, and then you can buy things again.
        </p>
      )}

      {(canonSlot || ocToken) && (
        <section aria-labelledby="characters" className="mb-16">
          <h2 id="characters" className="mb-4 text-3xl">
            Characters
          </h2>
          <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {canonSlot && (
              <Ware icon={ICONS[canonSlot.sku]} name={canonSlot.name} description={canonSlot.description} note={allowed && allowed.slots < RULES.canonMax ? `${RULES.canonMax - allowed.slots} left to buy` : null} below={allowed && <CanonSlots allowed={allowed} className="mt-4 sm:grid-cols-2 xl:grid-cols-4" />}>
                {!viewer ? signIn : allowed!.slots >= RULES.canonMax ? <p className="font-semibold text-muted-foreground">You have every slot.</p> : <BuyButton item={canonSlot} coins={viewer.coins} />}
              </Ware>
            )}
            {ocToken && (
              <Ware icon={ICONS[ocToken.sku]} name={ocToken.name} description={ocToken.description} note={!allowed ? null : allowed.tokens > 0 ? `You have ${allowed.tokens}` : allowed.freeOriginals > 0 ? "You don’t need one yet. Your free original is open" : null}>
                {!viewer ? signIn : <BuyButton item={ocToken} coins={viewer.coins} />}
              </Ware>
            )}
          </ul>
        </section>
      )}

      <section aria-labelledby="power">
        <h2 id="power" className="mb-4 text-3xl">
          Power
        </h2>
        <StrengthNote what="everything in this part" className="-mt-2 mb-4 max-w-3xl text-muted-foreground" />
        <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {items
            .filter((i) => !["COSMETIC", "CANON_SLOT", "OC_TOKEN"].includes(i.type))
            .map((i) => {
              const quantity = mine.get(i.id)?.quantity ?? 0;
              return (
                <Ware key={i.id} icon={ICONS[i.sku]} name={i.name} description={i.description} note={quantity > 0 && !["ATTRIBUTE_UP", "RESISTANCE"].includes(i.type) ? `You have ${quantity}` : null}>
                  {!viewer ? (
                    signIn
                  ) : i.type === "RANK_UP" ? (
                    raise ? (
                      <>
                        <Button asChild variant="outline" className="h-10 px-4 font-bold">
                          <a href="#rank-up">
                            Choose who <ArrowDown aria-hidden />
                          </a>
                        </Button>
                        <span className="num">From {i.cost.toLocaleString("en-US")} coins</span>
                      </>
                    ) : (
                      <p className="text-sm text-muted-foreground">Needs an approved character</p>
                    )
                  ) : i.type === "ATTRIBUTE_UP" ? (
                    <TrainingButton item={i} coins={power} token={raise ? { cost: token.cost, held: tokens } : null} characters={characters.map((c) => ({ id: c.id, name: called(c), portraitUrl: c.portraitUrl, stats: pickStats(c.stats!), fighting: c.combatants.length > 0 }))} />
                  ) : i.type === "RESISTANCE" ? (
                    <ResistanceButton
                      item={i}
                      coins={power}
                      characters={characters.map((c) => ({ id: c.id, name: called(c), portraitUrl: c.portraitUrl, fighting: c.combatants.length > 0, rankOrder: getRank(c.stats!.total, ranks).order, resistances: readResistances(c.resistances), weakTypes: readWeaknesses(c.weaknesses).flatMap((w) => (w.kind === "broad" ? [w.type] : [])) }))}
                    />
                  ) : (
                    <BuyButton item={i} coins={power} />
                  )}
                </Ware>
              );
            })}
        </ul>
        {raise && (
          <div id="rank-up" className="mt-8 scroll-mt-24">
            <h3 className="mb-1 text-2xl">Rank up</h3>
            <p className="mb-4 max-w-3xl text-muted-foreground">
              {tokens > 0 && `You already hold ${tokens === 1 ? "a rank token" : `${tokens} rank tokens`}, so the next one is free. `}
              The first rank costs {token.cost.toLocaleString("en-US")} coins, and each one after that costs {(priceAtRank(token.cost, 2) - token.cost).toLocaleString("en-US")} more. The new points are shared out in proportion to what a character already has, and everything they trained comes with them.
            </p>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
              {characters.map((c) => (
                <RankUpCard key={c.id} item={{ ...token, held: tokens }} coins={power} boosted={power < viewer.coins ? fromBoost(viewer) : 0} character={{ id: c.id, name: called(c), portraitUrl: c.portraitUrl, loadout: toLoadout(c.cosmetics), stats: pickStats(c.stats!), rank: c.stats!.rank, fighting: c.combatants.length > 0 }} />
              ))}
            </div>
          </div>
        )}
      </section>

      <section aria-labelledby="wardrobe" className="mt-16">
        <h2 id="wardrobe" className="text-3xl">
          Wardrobe
        </h2>
        <p className="mb-5 text-muted-foreground">Press anything to try it on. Once it is yours, any of your characters can wear it.</p>
        <Wardrobe
          coins={viewer?.coins ?? null}
          items={items.flatMap((i) => (i.cosmeticType && i.cosmeticType !== "BANNER" && i.cosmeticType !== "SCENE" && i.cosmeticType !== "CARD" && i.cosmeticType !== "FONT" && i.cosmeticType !== "PHONE" && i.cosmeticType !== "COMIC" ? [{ id: i.id, name: i.name, type: i.cosmeticType, cost: i.cost, design: i.design as Record<string, string>, owned: mine.has(i.id) }] : []))}
        />
      </section>

      {pieces.length > 0 && (
        <section aria-labelledby="cards" className="mt-16 scroll-mt-24">
          <h2 id="cards" className="text-3xl">
            Card decorations
          </h2>
          <p className="mb-5 max-w-3xl text-muted-foreground">
            Every character has a card that goes next to what they post. The colours, lettering, name styles and plenty more are free. These are the extras, and once you own one, all of your characters can wear it.{tier > 0 && " As a booster you pay half for them."}
          </p>
          <CardWindow items={pieces} view={model} design={model.design} coins={viewer?.coins ?? null} studio={characters[0] ? `/characters/${characters[0].id}/card` : null} boosting={{ tier, topTier: topTier(switches) }} />
          {!viewer && <div className="mt-6">{signIn}</div>}
        </section>
      )}

      {fonts.length > 0 && (
        <section aria-labelledby="fonts" className="mt-16 scroll-mt-24">
          <h2 id="fonts" className="text-3xl">
            Fonts
          </h2>
          <p className="mb-5 max-w-3xl text-muted-foreground">
            For a word, a line or everything one of your characters says. You start with {FONTS.length - PAID_FONTS.length} of them, under the font button wherever you write. These are the extras, and once you own one it is yours in every post.
          </p>
          <FontWindow items={fonts} coins={viewer?.coins ?? null} />
          {!viewer && <div className="mt-6">{signIn}</div>}
        </section>
      )}

      {phones.length > 0 && (
        <section aria-labelledby="phones" className="mt-16 scroll-mt-24">
          <h2 id="phones" className="text-3xl">
            Phones
          </h2>
          <p className="mb-6 max-w-3xl text-muted-foreground">
            Every character carries one. A new phone changes the case, the icons, the lettering and the wallpaper, and once you own it all of your characters can use it. The first three are free, and boosters at the highest tier are lent a golden one.{" "}
            {viewer && (
              <Link href="/phone/settings" className="inline-link">
                Change yours in its settings
              </Link>
            )}
          </p>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-9 sm:grid-cols-3 lg:grid-cols-4">
            {phones.map(({ item, skin }) => (
              <li key={item.id} className="flex min-w-0 flex-col items-center gap-3 text-center">
                <span className="text-[1.7rem] sm:text-[1.9rem]">
                  <SkinPicture skin={skin} dark={(viewer?.settings.theme ?? "dark") !== "light"} />
                </span>
                <div className="flex-1">
                  <h3 className="text-xl leading-tight">{skin.name}</h3>
                  <p className="mt-0.5 text-sm text-balance text-muted-foreground">{skin.about}</p>
                </div>
                {mine.has(item.id) ? (
                  <p className="flex h-10 items-center gap-1.5 font-bold">
                    <Check className="size-5 text-good" aria-hidden /> Yours
                  </p>
                ) : viewer ? (
                  <BuyButton item={item} coins={viewer.coins} />
                ) : (
                  <p className="num flex h-10 items-center font-bold">{item.cost} coins</p>
                )}
              </li>
            ))}
          </ul>
          {!viewer && <div className="mt-6">{signIn}</div>}
        </section>
      )}

      {finishes.length > 0 && (
        <section aria-labelledby="comics" className="mt-16 scroll-mt-24">
          <h2 id="comics" className="text-3xl">
            Comic covers
          </h2>
          <p className="mb-6 max-w-3xl text-muted-foreground">
            A foil or hologram variant shines when the light moves over it. Silver foil and the rainbow hologram are free, and so is everything else in the Cover Studio. These four are the extras.{" "}
            {viewer && (
              <Link href="/me/shelf" className="inline-link">
                Your comics are in your Long Box
              </Link>
            )}
          </p>
          <FinishWindow items={finishes} coins={viewer?.coins ?? null} sample={sample ?? { cover: null, title: "Your comic" }} />
          {!viewer && <div className="mt-6">{signIn}</div>}
        </section>
      )}

      {scenes.length > 0 && (
        <section aria-labelledby="scenes" className="mt-16 scroll-mt-24">
          <h2 id="scenes" className="text-3xl">
            Animated scenes
          </h2>
          <p className="mb-5 text-muted-foreground">
            One plays across the top of your profile, over your banner if you have one.{" "}
            {viewer && (
              <Link href="/settings/profile" className="inline-link">
                Try them on your profile
              </Link>
            )}
          </p>
          <ul className="grid grid-cols-1 gap-x-4 gap-y-7 sm:grid-cols-2 lg:grid-cols-4">
            {scenes.map((s) => {
              const { scene } = s.design as { scene?: string };
              const own = mine.get(s.id);
              return (
                <li key={s.id}>
                  <div className="relative aspect-[5/2] overflow-hidden rounded-md bg-well">{isScene(scene) && <Scene scene={scene} />}</div>
                  <div className="mt-3 space-y-3">
                    <div>
                      <h3 className="text-xl">{s.name}</h3>
                      <p className="text-sm text-muted-foreground">{s.description}</p>
                    </div>
                    {!viewer ? signIn : own ? <BannerButton itemId={s.id} name={s.name} equipped={own.equipped} kind="Scene" /> : <BuyButton item={s} coins={viewer.coins} />}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section aria-labelledby="banners" className="mt-16 scroll-mt-24">
        <h2 id="banners" className="mb-4 text-3xl">
          Profile banners
        </h2>
        {custom && (
          <div className="mb-8 rounded-md bg-card p-5">
            <div className="flex gap-4">
              <span className="flex w-12 shrink-0 justify-center pt-1 text-gold-ink" aria-hidden>
                <ImagePlus className="size-9" />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="text-2xl">{custom.name}</h3>
                <p className="mt-1 mb-4 text-muted-foreground">{custom.description}</p>
                {!viewer ? signIn : mine.has(custom.id) ? <CustomBanner itemId={custom.id} name={custom.name} art={mine.get(custom.id)!.art} equipped={mine.get(custom.id)!.equipped} /> : <BuyButton item={custom} coins={viewer.coins} />}
              </div>
            </div>
          </div>
        )}
        <ul className="grid grid-cols-1 gap-x-4 gap-y-7 md:grid-cols-2">
          {banners.map((b) => {
            const design = b.design as { art: string; position?: string };
            const own = mine.get(b.id);
            return (
              <li key={b.id}>
                <div className="relative aspect-[3/1] overflow-hidden rounded-md bg-well">
                  <Image src={design.art} alt="" fill sizes="(min-width: 768px) 600px, 100vw" placeholder="blur" blurDataURL={BLUR} className="object-cover" style={{ objectPosition: design.position }} />
                </div>
                <div className="mt-3 flex items-center justify-between gap-4">
                  <div>
                    <h3 className="text-xl">{b.name}</h3>
                    <p className="text-sm text-muted-foreground">{b.description}</p>
                  </div>
                  {!viewer ? signIn : own ? <BannerButton itemId={b.id} name={b.name} equipped={own.equipped} /> : <BuyButton item={b} coins={viewer.coins} />}
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

const ICONS: Record<string, ReactNode> = {
  "canon-slot": <UserPlus className="size-9" />,
  "oc-token": <PenLine className="size-9" />,
  "rank-token": <RankInsignia order={4} className="h-9 w-11" />,
  "attribute-5": <Clapperboard className="size-9" />,
  "resistance-minor": <ShieldPlus className="size-9" />,
  "resistance-major": <ShieldCheck className="size-9" />,
  "health-pack": <HeartPulse className="size-9" />,
  "lazarus-vial": <FlaskConical className="size-9" />,
};

function Ware({ icon, name, description, note, below, children }: { icon: ReactNode; name: string; description: string; note: string | null; below?: ReactNode; children: ReactNode }) {
  return (
    <li className="flex gap-4 rounded-md bg-card p-5">
      <span className="flex w-12 shrink-0 justify-center pt-1 text-gold-ink" aria-hidden>
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="text-2xl">{name}</h3>
        <p className="mt-1 text-muted-foreground">{description}</p>
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
          {children}
          {note && <span className="font-semibold">{note}</span>}
        </div>
        {below}
      </div>
    </li>
  );
}
