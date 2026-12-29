import Link from "@/components/link";
import type { comicsForHome } from "@/lib/comics/around";
import { monthName } from "@/lib/comics/kinds";
import { ComicCover } from "./cover";

/** The front page's corner of the comic rack: last month's winning cover, and the newest issues. */
export function HomeCorner({ comics: { winner, fresh } }: { comics: Awaited<ReturnType<typeof comicsForHome>> }) {
  if (!winner && fresh.length === 0) return null;
  return (
    <section data-testid="home-comics">
      <h2 className="mb-3 text-2xl">
        <Link href="/rack" className="hover:underline">
          On the comic rack
        </Link>
      </h2>
      {winner && (
        <Link href={`/comics/runs/${winner.runId}`} className="cx-home-winner group" data-testid="home-winner">
          <ComicCover cover={winner.cover} title={winner.title} sizes="130px" className="w-28 shrink-0 shadow-xl" />
          <span className="min-w-0">
            <span className="block text-sm font-bold">Cover of the Month</span>
            <span className="display mt-1 block text-2xl [overflow-wrap:anywhere] group-hover:underline">{winner.title}</span>
            <span className="mt-1.5 block text-sm">
              {monthName(winner.month)}, by {winner.username}
            </span>
          </span>
        </Link>
      )}
      {fresh.length > 0 && (
        <ul className="grid grid-cols-3 gap-2.5">
          {fresh.map((r) => (
            <li key={r.id} className="min-w-0">
              <Link href={`/comics/runs/${r.id}`} className="group block rounded-sm outline-none focus-visible:ring-4 focus-visible:ring-ring">
                <ComicCover cover={r.cover} title={r.title} line={r.subtitle} sizes="(min-width: 1024px) 96px, 30vw" />
                <span className="mt-1.5 block truncate text-sm font-bold group-hover:underline">{r.title}</span>
                {r.latest && <span className="num block text-sm text-muted-foreground">#{r.latest.issueNumber}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link href="/rack" className="inline-link mt-3 inline-block">
        All comics
      </Link>
    </section>
  );
}
