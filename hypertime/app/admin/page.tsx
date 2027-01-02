import type { Metadata } from "next";
import Form from "next/form";
import { notFound } from "next/navigation";
import { ADMIN_TABS, AdminNav } from "@/components/admin/admin-nav";
import { Announcements, Players, RankTable, StockList } from "@/components/admin/admin-panels";
import { ArenaDesk } from "@/components/admin/arena-desk";
import { BoosterPanel } from "@/components/admin/booster-panel";
import { DiscordPanel } from "@/components/admin/discord-panel";
import { EmailPanel } from "@/components/admin/email-panel";
import { NpcDesk } from "@/components/admin/npc-desk";
import { PhonePanel } from "@/components/admin/phone-panel";
import { RoleList } from "@/components/admin/role-list";
import { ScaleTable } from "@/components/admin/scale-desk";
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
import { arenaDesk } from "@/lib/nemesis/arenas";
import { npcOffice } from "@/lib/npcs/office";
import { phoneOffice } from "@/lib/phone/admin";
import { risesWithRank } from "@/lib/pricing";
import { scaleOffice } from "@/lib/scale/office";
import { getSkeets } from "@/lib/skeets/handle";
import { clipSpace } from "@/lib/clips";
import { pictureSpace } from "@/lib/uploads";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Admin" };



const KIND = { CANON_SLOT: "Characters", OC_TOKEN: "Characters", ATTRIBUTE_UP: "Power", RANK_UP: "Power", CONSUMABLE: "Fight supplies", RESISTANCE: "Power" };
const COSMETIC = { OUTFIT: "Outfits", EMBLEM: "Emblems", WEAPON: "Weapons", SCENE: "Animated scene", BANNER: "Banners", CARD: "Card decorations", FONT: "Fonts", PHONE: "Phones", COMIC: "Comic finishes" };

async function DiscordTab() {
  const skeets = getSkeets();
  const [report, roles] = await Promise.all([skeets?.report(), skeets?.roleDesk()]);
  return (
    <div className="space-y-14">
      <DiscordPanel report={report ?? null} />
      {roles && <RoleList desk={roles} />}
    </div>
  );
}

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  const viewer = await getViewer();
  if (viewer?.role !== "ADMIN") notFound();
  const params = await searchParams;
  const tab = ADMIN_TABS.find(([value]) => value === params.tab)?.[0] ?? "players";
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 60) : "";

  const [space, films] = await Promise.all([pictureSpace(), clipSpace()]);
  const mb = (n: number) => (n < 10 ? n.toFixed(1) : Math.round(n));

  return (
    <div className="page pb-16">
      <PageHeader title="Admin">{space && films && `Uploaded pictures take up ${mb(space.usedMb)} of the ${space.limitMb} MB set aside for them, and videos ${mb(films.usedMb)} of ${films.limitMb} MB.`}</PageHeader>
      <AdminNav here={tab} />
      {tab === "players" && <PlayersTab q={q} banned={params.banned === "1"} />}
      {tab === "email" && <EmailPanel from={emailEnabled() ? process.env.EMAIL_FROM! : null} to={viewer.email} />}
      {tab === "discord" && <DiscordTab />}
      {tab === "boosters" && <BoosterPanel desk={await boosterDesk()} />}
      {tab === "phone" && <PhonePanel office={await phoneOffice()} />}
      {tab === "npcs" && <NpcsTab q={q} />}
      {tab === "scales" && <ScalesTab q={q} />}
      {tab === "arenas" && <ArenaDesk arenas={await arenaDesk()} />}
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

async function NpcsTab({ q }: { q: string }) {
  return (
    <div className="space-y-8">
      <Form action="/admin" className="flex max-w-xl gap-2">
        <input type="hidden" name="tab" value="npcs" />
        <Input name="q" type="search" defaultValue={q} placeholder="NPC or player" aria-label="Find an NPC" />
        <Button type="submit" variant="secondary">
          Find
        </Button>
      </Form>
      <NpcDesk office={await npcOffice(q || undefined)} q={q} />
    </div>
  );
}

async function ScalesTab({ q }: { q: string }) {
  return (
    <div className="space-y-8">
      <Form action="/admin" className="flex max-w-xl gap-2">
        <input type="hidden" name="tab" value="scales" />
        <Input name="q" type="search" defaultValue={q} placeholder="Character, NPC or player" aria-label="Find somebody" />
        <Button type="submit" variant="secondary">
          Find
        </Button>
      </Form>
      <ScaleTable office={await scaleOffice(q || undefined)} q={q} />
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
