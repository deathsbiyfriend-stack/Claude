import { Lock, Pin, Swords } from "lucide-react";
import Link from "@/components/link";
import type { ThreadListItem } from "@/lib/forum";
import { listBoards } from "@/lib/boards";
import { turnsAmong } from "@/lib/threads/tracker";
import { Portrait, UserAvatar } from "../avatar";
import { StatusTag } from "../page-header";
import { TurnMark } from "../threads/turn-mark";
import { TimeAgo } from "../time-ago";

export async function ThreadList({ threads, showBoard, viewerId }: { threads: ThreadListItem[]; showBoard?: boolean; /** Marks the threads it is their turn in. */ viewerId?: string }) {
  const [boards, turns] = await Promise.all([showBoard ? listBoards().then((all) => new Map(all.map((b) => [b.slug, b.name]))) : null, viewerId && threads.length > 0 ? turnsAmong(viewerId) : null]);
  return (
    <ul className="space-y-1.5">
      {threads.map((t) => {
        const opening = t.posts[0];
        const speaker = opening?.character;
        return (
          <li key={t.id} className="relative flex items-center gap-4 rounded-md bg-card px-3 py-3 transition-colors focus-within:bg-accent hover:bg-accent sm:px-4">
            {speaker ? <Portrait src={speaker.portraitUrl} name={speaker.name} className="w-11" sizes="44px" /> : <UserAvatar user={t.author} size={44} />}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                {t.pinned && <Pin className="size-4 text-gold-ink" aria-label="Pinned" />}
                {t.locked && <Lock className="size-4 text-muted-foreground" aria-label="Locked" />}
                {t.encounters[0]?.kind === "BOSS" ? (
                  <span className="rounded-sm bg-crimson px-1.5 py-0.5 text-xs font-bold text-white">{t.encounters[0].status === "ACTIVE" ? "Boss fight" : "Heroes needed"}</span>
                ) : t.encounters[0]?.kind === "SKIRMISH" ? (
                  <span className="rounded-sm bg-[#ffc629] px-1.5 py-0.5 text-xs font-bold text-[#10153a]">{t.encounters[0].status === "ACTIVE" ? "Skirmish" : "Skirmish, not begun"}</span>
                ) : (
                  t.encounters.length > 0 && <Swords className="size-4 text-crimson-ink" aria-label="Fight in progress" />
                )}
                <Link href={`/threads/${t.id}`} className="text-lg leading-tight font-bold [font-stretch:88%] outline-none after:absolute after:inset-0 after:rounded-md focus-visible:after:ring-3 focus-visible:after:ring-ring focus-visible:after:ring-inset">
                  {t.title}
                </Link>
                {turns?.has(t.id) && <TurnMark turn="needs_response" />}
                {opening && opening.moderationStatus !== "APPROVED" && <StatusTag status={opening.moderationStatus} />}
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                {speaker ? `${speaker.alias || speaker.name}, ${speaker.isNpc ? "written" : "played"} by ${t.author.username}` : t.author.username}
                {boards && ` in ${boards.get(t.category) ?? t.category}`}
                {t.faction && ` for the ${t.faction.name.replace(/^The /, "")}`}
              </p>
            </div>
            <div className="hidden w-20 shrink-0 text-right sm:block">
              <span className="num block text-xl leading-none font-extrabold">{t._count.posts}</span>
              <span className="text-sm text-muted-foreground">{t._count.posts === 1 ? "reply" : "replies"}</span>
            </div>
            <TimeAgo date={t.lastPostAt} className="hidden w-28 shrink-0 text-right text-sm text-muted-foreground md:block" />
          </li>
        );
      })}
    </ul>
  );
}

export function Pager({ page, pages, href }: { page: number; pages: number; href: (page: number) => string }) {
  if (pages <= 1) return null;
  const link = "rounded-md border border-input px-4 py-2 font-semibold hover:bg-accent";
  return (
    <nav aria-label="Pages" className="mt-8 flex items-center gap-4">
      {page > 1 && (
        <Link className={link} href={href(page - 1)} rel="prev">
          Newer
        </Link>
      )}
      <span className="text-muted-foreground">
        Page {page} of {pages}
      </span>
      {page < pages && (
        <Link className={link} href={href(page + 1)} rel="next">
          Older
        </Link>
      )}
    </nav>
  );
}
