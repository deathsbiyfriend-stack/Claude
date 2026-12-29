import Link from "@/components/link";
import type { FileQueue } from "@/lib/nemesis/nemesis";
import { Checks, FileView, ThreatTag } from "../nemesis/bits";
import { RankBadge } from "../rank-badge";

/** A threat file, with everything the rules ask of it counted out. */
export function ThreatReview({ row }: { row: FileQueue[number] }) {
  const { character: c, file, checks, problems, lastRequest, arena } = row;
  return (
    <div className="space-y-7" data-testid="threat-review">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <ThreatTag tier={file.tier} />
          <RankBadge rank={c.rank} />
        </div>
        <h2 className="display mt-2 text-5xl [overflow-wrap:anywhere]">
          <Link href={`/characters/${c.id}`} className="hover:underline">
            {c.name}
          </Link>
        </h2>
        <p className="mt-1 text-muted-foreground">
          {c.isNpc ? "An NPC" : "A character"} of {row.owner.username}, with <span className="num font-bold">{c.total}</span> points. They fight with the sheet you know. The file only says how.
        </p>
      </div>
      {lastRequest && (
        <p className="rounded-md bg-card p-4">
          <span className="block font-bold">Asked for last time</span>
          {lastRequest}
        </p>
      )}
      {problems.length > 0 && (
        <ul className="rounded-md border border-crimson bg-crimson/12 px-4 py-3 font-semibold" data-testid="threat-problems">
          {problems.map((p) => (
            <li key={p.at + p.message}>{p.message}</li>
          ))}
        </ul>
      )}
      <Checks checks={checks} className="max-w-xl" />
      <FileView file={file} arena={arena} />
    </div>
  );
}
