import Image from "next/image";
import Link from "next/link";
import { BOARD_GROUPS } from "@/lib/boards";
import type { BoardSummary } from "@/lib/home";
import { TimeAgo } from "../time-ago";

export function BoardList({ boards }: { boards: BoardSummary[] }) {
  return (
    <div className="space-y-9">
      {BOARD_GROUPS.map((group) => (
        <section key={group} aria-labelledby={`group-${group.replaceAll(" ", "-")}`}>
          <h2 id={`group-${group.replaceAll(" ", "-")}`} className="mb-3 text-2xl">
            {group}
          </h2>
          <ul className="space-y-1.5">
            {boards
              .filter((b) => b.group === group)
              .map((board) => (
                <li key={board.slug} className="group relative flex min-h-24 items-stretch overflow-hidden rounded-md bg-card transition-colors focus-within:bg-accent hover:bg-accent">
                  <div className="cut-right relative w-24 shrink-0 bg-well sm:w-44">
                    <Image src={board.art} alt="" fill sizes="(min-width: 640px) 180px, 100px" className="object-cover transition-transform duration-500 group-hover:scale-105" />
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col justify-center gap-x-6 gap-y-2 py-3 pr-4 pl-3 sm:pl-5 md:flex-row md:items-center">
                    <div className="min-w-0 flex-1">
                      <h3 className="text-2xl leading-none">
                        <Link href={`/boards/${board.slug}`} className="outline-none after:absolute after:inset-0 after:rounded-md focus-visible:after:ring-3 focus-visible:after:ring-ring focus-visible:after:ring-inset">
                          {board.name}
                        </Link>
                      </h3>
                      <p className="mt-1.5 text-[0.9375rem] leading-snug text-muted-foreground">{board.about}</p>
                    </div>
                    <div className="min-w-0 text-sm md:w-52 md:shrink-0">
                      {board.latest ? (
                        <>
                          <Link href={`/threads/${board.latest.id}`} className="relative z-10 line-clamp-2 font-semibold text-link hover:underline">
                            {board.latest.title}
                          </Link>
                          <p className="mt-0.5 text-muted-foreground">
                            <TimeAgo date={board.latest.lastPostAt} />, {board.threads} {board.threads === 1 ? "thread" : "threads"}
                          </p>
                        </>
                      ) : (
                        <p className="text-muted-foreground">No threads yet</p>
                      )}
                    </div>
                  </div>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
