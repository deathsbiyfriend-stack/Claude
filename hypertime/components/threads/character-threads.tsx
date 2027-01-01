import type { scenesOf } from "@/lib/threads/tracker";
import { count, ENDING } from "@/lib/threads/turns";
import { Portrait } from "../avatar";
import Link from "../link";
import { TimeAgo } from "../time-ago";
import { readEnding } from "./end-panel";
import { TurnMark } from "./turn-mark";

/** On somebody's page: the stories they are in, and who they share the most of them with. Only their player sees whose turn it is. */
export function CharacterThreads({ characterId, scenes, mine }: { characterId: string; scenes: Awaited<ReturnType<typeof scenesOf>>; mine: boolean }) {
  const { total, going, stars, threads } = scenes;
  return (
    <section data-testid="character-threads">
      <h2 className="text-3xl">Threads</h2>
      <p className="mt-1 mb-4 text-muted-foreground">
        In {count(total, "thread")}
        {going === total ? (total === 1 ? ", still going." : ", all still going.") : going === 0 ? (total === 1 ? ", and it is over." : ", and all of them are over.") : `, ${going} still going.`}
      </p>
      <ul className="space-y-3.5">
        {threads.map((t) => (
          <li key={t.threadId} data-status={t.status}>
            {mine && !t.out && t.status !== "locked" && (
              <div className="mb-1.5">
                <TurnMark turn={t.status} />
              </div>
            )}
            <Link href={`/threads/${t.threadId}${mine && t.firstNew ? `#post-${t.firstNew}` : ""}`} className="font-semibold text-link [overflow-wrap:anywhere] hover:underline">
              {t.title}
            </Link>
            <span className="block text-sm text-muted-foreground">
              {t.status === "locked" && `${readEnding(t.ending) ? ENDING[readEnding(t.ending)!].words : "Locked"}, last seen `}
              {t.status !== "locked" && t.out && "Stepped out, last seen "}
              <TimeAgo date={t.lastOwn} />
            </span>
          </li>
        ))}
      </ul>
      {mine && (
        <Link href={`/threads/tracker?character=${characterId}`} className="inline-link mt-4 inline-block font-semibold">
          {threads.length < total ? `All ${total} threads` : "Whose turn it is"}
        </Link>
      )}
      {stars.length > 0 && (
        <>
          <h3 className="mt-7 mb-3 text-xl">Most often seen with</h3>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-3" data-testid="co-stars">
            {stars.map((s) => (
              <li key={s.characterId}>
                <Link href={`/characters/${s.characterId}`} className="group block rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/60" title={`${s.name}: ${count(s.shared, "thread")} together`}>
                  <span className="relative block">
                    <Portrait src={s.portraitUrl} name={s.name} className="w-full" sizes="96px" />
                    <span className="num absolute right-0 bottom-0 min-w-6 rounded-tl-sm bg-[#0a1130] px-1.5 text-center text-sm leading-6 font-extrabold text-[#eef2ff]" aria-label={`${count(s.shared, "thread")} together`}>
                      {s.shared}
                    </span>
                  </span>
                  <span className="mt-1 line-clamp-2 text-sm leading-tight font-bold [overflow-wrap:anywhere] group-hover:underline">{s.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
