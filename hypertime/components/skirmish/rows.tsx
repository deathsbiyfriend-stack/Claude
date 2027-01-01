import { Portrait } from "@/components/avatar";
import Link from "@/components/link";
import type { SkirmishRow } from "@/lib/skirmish/read";
import { versus } from "@/lib/skirmish/words";

/** Skirmishes in a narrow column: two faces, who it is between, and whether there is still room. */
export function SkirmishRows({ fights }: { fights: SkirmishRow[] }) {
  return (
    <ul className="space-y-1.5">
      {fights.map((f) => {
        const free = f.A.room + f.B.room - f.A.people.length - f.B.people.length;
        return (
          <li key={f.id}>
            <Link href={`/threads/${f.threadId}#fight`} className="flex items-center gap-3 rounded-md bg-card px-3 py-2.5 hover:bg-accent">
              <span className="flex shrink-0 gap-1">
                {(["A", "B"] as const).map((side) => (
                  <span key={side} data-team={side} className="border-b-4 border-(--team)">
                    {f[side].people[0] ? <Portrait src={f[side].people[0].portraitUrl} name={f[side].people[0].name} className="w-9 rounded-b-none" sizes="36px" /> : <span className="grid aspect-[4/5] w-9 place-items-center rounded-t-sm bg-muted text-lg font-bold text-muted-foreground">?</span>}
                  </span>
                ))}
              </span>
              <span className="min-w-0 leading-snug">
                <span className="line-clamp-2 font-bold">{versus({ A: f.A.name, B: f.B.name })}</span>
                <span className="block text-sm text-muted-foreground">{f.stage === "LIVE" ? (f.paused ? "Paused" : `Round ${f.round}, ${f.A.people.length} against ${f.B.people.length}`) : f.open ? `Room for ${free === 1 ? "one" : free} more` : free === 0 ? "Everybody is in" : "By invitation"}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
