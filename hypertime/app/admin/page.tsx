import type { Metadata } from "next";
import Form from "next/form";
import { notFound } from "next/navigation";
import { Announcements, Players, RankTable, StockList } from "@/components/admin/admin-panels";
import { BoosterPanel } from "@/components/admin/booster-panel";
import { DiscordPanel } from "@/components/admin/discord-panel";
import { EmailPanel } from "@/components/admin/email-panel";
import { BoardEditor, FactionEditor } from "@/components/admin/places";
import Link from "@/components/link";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { activeBan, banLength } from "@/lib/ban-rules";
import { boosterDesk } from "@/lib/boosters/overview";
import { boardOverview } from "@/lib/home";
import { TROPHIES } from "@/lib/cards/catalog";
import { db } from "@/lib/db";
import { getRanks } from "@/lib/economy";
import { emailEnabled } from "@/lib/email";
import { risesWithRank } from "@/lib/pricing";
import { getSkeets } from "@/lib/skeets/handle";
import { pictureSpace } from "@/lib/uploads";
import { cn } from "@/lib/utils";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Admin" };

const TABS = [
  ["players", "Players"],
  ["announcements", "Announcements"],
  ["boards", "Boards"],
  ["factions", "Factions"],
  ["ranks", "Ranks"],
  ["shop", "Shop"],
  ["email", "Email"],
  ["discord", "Discord"],
  ["boosters", "Boosters"],
] as const;
type Tab = (typeof TABS)[number][0];

const KIND = { CANON_SLOT: "Characters", OC_TOKEN: "Characters", ATTRIBUTE_UP: "Power", RANK_UP: "Power", CONSUMABLE: "Fight supplies", RESISTANCE: "Power" };
const COSMETIC = { OUTFIT: "Outfits", EMBLEM: "Emblems", WEAPON: "Weapons", SCENE: "Animated scene", BANNER: "Banners", CARD: "Card decorations", FONT: "Fonts" };

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  const viewer = await getViewer();
  if (viewer?.role !== "ADMIN") notFound();
  const params = await searchParams;
  const tab: Tab = TABS.find(([value]) => value === params.tab)?.[0] ?? "players";
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 60) : "";

  const space = await pictureSpace();

  return (
    <div className="page pb-16">
      <PageHeader title="Admin">{space && `Uploaded pictures take up ${space.usedMb < 10 ? space.usedMb.toFixed(1) : Math.round(space.usedMb)} of the ${space.limitMb} MB set aside for them.`}</PageHeader>
      <nav aria-label="Admin sections" className="mb-8 flex gap-x-1 overflow-x-auto border-b">
        {TABS.map(([value, label]) => (
          <Link
            key={value}
            href={`/admin?tab=${value}`}
            aria-current={value === tab ? "page" : undefined}
            className={cn("-mb-px border-b-3 border-transparent px-4 py-2.5 font-bold whitespace-nowrap text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:ring-inset", value === tab && "border-gold text-foreground")}
          >
            {label}
          </Link>
        ))}
      </nav>
      {tab === "players" && <PlayersTab q={q} banned={params.banned === "1"} />}
      {tab === "email" && <EmailPanel from={emailEnabled() ? process.env.EMAIL_FROM! : null} to={viewer.email} />}
      {tab === "discord" && <DiscordPanel report={(await getSkeets()?.report()) ?? null} />}
      {tab === "boosters" && <BoosterPanel desk={await boosterDesk()} />}
      {tab === "announcements" && <Announcements items={await db.announcement.findMany({ orderBy: [{ pinned: "desc" }, { publishedAt: "desc" }], select: { id: true, title: true, content: true, pinned: true, publishedAt: true } })} />}
      {tab === "ranks" && <RankTable ranks={await getRanks()} />}
      {tab === "shop" && (
        <StockList
          items={(await db.shopItem.findMany({ orderBy: [{ type: "asc" }, { cosmeticType: "asc" }, { cost: "asc" }] })).filter((i) => !(i.design as { trophy?: boolean } | null)?.trophy).map((i) => ({ id: i.id, name: i.name, cost: i.cost, available: i.available, rises: risesWithRank(i.type), early: i.cosmeticType === "CARD" ? { until: i.earlyUntil && i.earlyUntil > new Date() ? i.earlyUntil : null } : undefined, kind: i.type === "COSMETIC" ? COSMETIC[i.cosmeticType!] : KIND[i.type] }))}
        />
      )}
      {tab === "boards" && <BoardEditor boards={await boardOverview(viewer)} />}
      {tab === "factions" && (
        <FactionEditor
          factions={(await db.faction.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { members: true, threads: true } } } })).map(({ slug, name, motto, about, color, _count }) => ({ slug, name, motto, about, color, ..._count }))}
        />
      )}
    </div>
  );
}

const PAGE = 50;

async function PlayersTab({ q, banned }: { q: string; banned: boolean }) {
  const where = {
    ...(q && { OR: [{ username: { contains: q, mode: "insensitive" as const } }, { email: { contains: q, mode: "insensitive" as const } }] }),
    ...(banned && { bans: { some: activeBan() } }),
  };
  const [users, total] = await Promise.all([
    db.user.findMany({ where, orderBy: { createdAt: "desc" }, take: PAGE, select: { id: true, username: true, email: true, role: true, coins: true, boosterTier: true, boosterGift: true, avatarUrl: true, createdAt: true, emailConfirmedAt: true, bans: { where: activeBan(), take: 1, select: { until: true, reason: true } }, _count: { select: { characters: true } }, inventory: { where: { item: { sku: { in: TROPHIES.map((t) => t.sku) } } }, select: { item: { select: { sku: true } } } } } }),
    db.user.count({ where }),
  ]);
  return (
    <div className="space-y-5">
      <Form action="/admin" className="flex max-w-xl gap-2">
        <input type="hidden" name="tab" value="players" />
        <Input name="q" type="search" defaultValue={q} placeholder="Username or email" aria-label="Find a player" />
        <Button type="submit" variant="secondary">
          Find
        </Button>
        <Button asChild variant="ghost">
          <Link href={banned ? "/admin?tab=players" : "/admin?tab=players&banned=1"}>{banned ? "Show everyone" : "Show banned"}</Link>
        </Button>
      </Form>
      {users.length === 0 ? <p className="text-lg text-muted-foreground">{q ? `Nobody matches “${q}”.` : "Nobody is banned."}</p> : <Players players={users.map(({ _count, bans, emailConfirmedAt, inventory, ...u }) => ({
          ...u,
          characters: _count.characters,
          trophies: inventory.map((i) => i.item.sku!),
          ban: bans[0] ? `Banned ${banLength(bans[0].until)}. ${bans[0].reason}` : null,
          unconfirmed: emailEnabled() && !emailConfirmedAt && u.role === "USER",
        }))} />}
      {total > users.length && (
        <p className="text-muted-foreground">
          Showing the newest {users.length} of {total}. Search to find the rest.
        </p>
      )}
    </div>
  );
}
