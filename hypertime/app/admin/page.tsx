import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Announcements, NewFaction, Players, RankTable, StockList } from "@/components/admin/admin-panels";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { db } from "@/lib/db";
import { getRanks } from "@/lib/economy";
import { cn } from "@/lib/utils";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Admin" };

const TABS = [
  ["players", "Players"],
  ["announcements", "Announcements"],
  ["ranks", "Ranks"],
  ["shop", "Shop"],
  ["factions", "Factions"],
] as const;
type Tab = (typeof TABS)[number][0];

const KIND = { ATTRIBUTE_UP: "Power", RANK_UP: "Power", CONSUMABLE: "Fight supplies" };
const COSMETIC = { OUTFIT: "Outfits", EMBLEM: "Emblems", WEAPON: "Weapons", BANNER: "Banners" };

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  if ((await getViewer())?.role !== "ADMIN") notFound();
  const params = await searchParams;
  const tab: Tab = TABS.find(([value]) => value === params.tab)?.[0] ?? "players";
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 60) : "";

  return (
    <div className="page pb-16">
      <PageHeader title="Admin" />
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
      {tab === "players" && <PlayersTab q={q} />}
      {tab === "announcements" && <Announcements items={await db.announcement.findMany({ orderBy: [{ pinned: "desc" }, { publishedAt: "desc" }], select: { id: true, title: true, content: true, pinned: true, publishedAt: true } })} />}
      {tab === "ranks" && <RankTable ranks={await getRanks()} />}
      {tab === "shop" && (
        <StockList
          items={(await db.shopItem.findMany({ orderBy: [{ type: "asc" }, { cosmeticType: "asc" }, { cost: "asc" }] })).map((i) => ({ id: i.id, name: i.name, cost: i.cost, available: i.available, kind: i.type === "COSMETIC" ? COSMETIC[i.cosmeticType!] : KIND[i.type] }))}
        />
      )}
      {tab === "factions" && <NewFaction existing={(await db.faction.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { members: true } } } })).map((f) => ({ slug: f.slug, name: f.name, color: f.color, members: f._count.members }))} />}
    </div>
  );
}

const PAGE = 50;

async function PlayersTab({ q }: { q: string }) {
  const where = q ? { OR: [{ username: { contains: q, mode: "insensitive" as const } }, { email: { contains: q, mode: "insensitive" as const } }] } : {};
  const [users, total] = await Promise.all([
    db.user.findMany({ where, orderBy: { createdAt: "desc" }, take: PAGE, select: { id: true, username: true, email: true, role: true, coins: true, avatarUrl: true, createdAt: true, _count: { select: { characters: true } } } }),
    db.user.count({ where }),
  ]);
  return (
    <div className="space-y-5">
      <Form action="/admin" className="flex max-w-md gap-2">
        <input type="hidden" name="tab" value="players" />
        <Input name="q" type="search" defaultValue={q} placeholder="Username or email" aria-label="Find a player" />
        <Button type="submit" variant="secondary">
          Find
        </Button>
      </Form>
      {users.length === 0 ? <p className="text-lg text-muted-foreground">Nobody matches “{q}”.</p> : <Players players={users.map(({ _count, ...u }) => ({ ...u, characters: _count.characters }))} />}
      {total > users.length && (
        <p className="text-muted-foreground">
          Showing the newest {users.length} of {total}. Search to find the rest.
        </p>
      )}
    </div>
  );
}
