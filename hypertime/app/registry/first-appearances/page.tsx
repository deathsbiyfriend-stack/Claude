import type { Metadata } from "next";
import { Portrait } from "@/components/avatar";
import { ComicCover } from "@/components/comics/cover";
import { Shelves } from "@/components/comics/shelves";
import { selectClass } from "@/components/field";
import { Pager } from "@/components/forum/thread-list";
import Link from "@/components/link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { issueName } from "@/lib/comics/kinds";
import { firstAppearances } from "@/lib/comics/read";
import { cn } from "@/lib/utils";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "First appearances", description: "The issue in which each character was seen for the first time." };

const SORTS = { newest: "Newest first", oldest: "Oldest first", name: "By name" } as const;

export default async function FirstAppearances({ searchParams }: PageProps<"/registry/first-appearances">) {
  const asked = await searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
  const q = one(asked.q).trim().slice(0, 60);
  const sort = one(asked.sort) in SORTS ? (one(asked.sort) as keyof typeof SORTS) : "newest";
  const page = Math.min(500, Math.max(1, Math.floor(Number(one(asked.page))) || 1));
  const found = await firstAppearances(await getViewer(), { q: q || undefined, sort, page });
  const href = (p: number) => `/registry/first-appearances?${new URLSearchParams({ ...(q && { q }), ...(sort !== "newest" && { sort }), ...(p > 1 && { page: String(p) }) })}`;
  return (
    <div className="page pb-16">
      <PageHeader title="First appearances" className="pb-3">The issue in which each character was seen for the first time. It is written down once, and it never moves.</PageHeader>
      <Shelves here="/registry/first-appearances" />
      <form action="/registry/first-appearances" className="mt-6 mb-8 flex flex-wrap gap-2" role="search">
        <Input type="search" name="q" defaultValue={q} placeholder="A character" aria-label="Find a character" className="w-full sm:w-64" />
        <select name="sort" defaultValue={sort} aria-label="Order" className={cn(selectClass, "w-auto")}>
          {Object.entries(SORTS).map(([key, name]) => (
            <option key={key} value={key}>
              {name}
            </option>
          ))}
        </select>
        <Button type="submit" variant="outline">
          Look
        </Button>
      </form>
      {found.rows.length === 0 ? (
        <EmptyState title={q ? "Nobody by that name yet" : "Nobody has appeared in a comic yet"} action={<Button asChild variant="outline"><Link href="/rack">Look at the rack</Link></Button>}>
          The first comic with a character in it is entered here by itself, as soon as it reaches the rack.
        </EmptyState>
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {found.rows.map((r) => (
            <li key={r.id} className="flex items-stretch gap-3 rounded-md bg-card p-3" data-testid="first-appearance">
              <Link href={`/characters/${r.character.id}`} aria-hidden tabIndex={-1}>
                <Portrait src={r.character.portraitUrl} name={r.character.called} sizes="72px" className="w-[4.5rem]" />
              </Link>
              <Link href={`/comics/runs/${r.issue.runId}/read?issue=${r.issue.id}`} aria-hidden tabIndex={-1}>
                <ComicCover cover={r.issue.cover} title={r.issue.runTitle} number={r.issue.number} sizes="64px" className="w-16" />
              </Link>
              <div className="flex min-w-0 flex-1 flex-col py-0.5">
                <Link href={`/characters/${r.character.id}`} className="text-lg leading-tight font-bold [font-stretch:88%] [overflow-wrap:anywhere] hover:underline">
                  {r.character.called}
                </Link>
                <Link href={`/comics/runs/${r.issue.runId}/read?issue=${r.issue.id}`} className="inline-link mt-1 text-[0.9375rem] leading-snug [overflow-wrap:anywhere]">
                  {issueName(r.issue.runTitle, r.issue.number)}
                </Link>
                <p className="mt-auto text-sm text-muted-foreground">{r.registeredAt.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" })}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Pager page={page} pages={found.pages} href={href} />
    </div>
  );
}
