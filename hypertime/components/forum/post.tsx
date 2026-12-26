import Link from "@/components/link";
import type { ThreadPost } from "@/lib/thread-view";
import { cn } from "@/lib/utils";
import { Portrait, UserAvatar } from "../avatar";
import { CombatLogCard } from "../combat/combat-log-card";
import { toLoadout } from "../cosmetics";
import { StatusTag } from "../page-header";
import { RankBadge } from "../rank-badge";
import { Story } from "../story";
import { TimeAgo } from "../time-ago";
import { PostTools } from "./post-tools";

const HELD = { PENDING: "The writing for this turn is waiting for a moderator.", DENIED: "A moderator asked for changes to this post.", APPROVED: "" };

/** `now` comes from the server so a turn is only "fresh", and animated, for a few minutes. */
export function Post({ post, now, locked, parentId, nested }: { post: ThreadPost; now: number; locked: boolean; parentId?: string; nested?: boolean }) {
  const { character, author } = post;
  const speaker = character ? character.alias || character.name : author.username;
  const faction = character?.membership?.faction;
  const combat = post.kind === "COMBAT" && post.combatLog;

  return (
    <article id={`post-${post.id}`} className={cn("scroll-mt-24 target:[&>div]:shadow-[inset_0_0_0_2px_var(--gold)]")} aria-label={`Post by ${speaker}`}>
      <div className={cn("rounded-md bg-card", nested ? "p-4 sm:p-5" : "p-4 sm:p-6")}>
        <div className={cn("flex flex-col gap-x-7 gap-y-4", !nested && "sm:flex-row")}>
          <header className={cn("flex shrink-0 gap-3.5", !nested && "sm:w-36 sm:flex-col sm:gap-2.5")}>
            {character ? (
              <Link href={`/characters/${character.id}`} className="shrink-0 self-start" tabIndex={-1} aria-hidden>
                <Portrait src={character.portraitUrl} name={character.name} loadout={toLoadout(character.cosmetics)} className={cn("w-16", !nested && "sm:w-36")} sizes="144px" />
              </Link>
            ) : (
              <UserAvatar user={author} size={nested ? 52 : 60} />
            )}
            <div className="min-w-0 space-y-1.5">
              <p className={cn("leading-none font-extrabold [font-stretch:78%] [overflow-wrap:anywhere]", nested ? "text-xl" : "text-2xl")}>
                {character ? (
                  <Link href={`/characters/${character.id}`} className="hover:underline">
                    {speaker}
                  </Link>
                ) : (
                  <Link href={`/u/${author.username}`} className="hover:underline">
                    {speaker}
                  </Link>
                )}
              </p>
              {character?.stats && <RankBadge rank={character.stats.rank} />}
              <div className="text-sm leading-snug text-muted-foreground">
                {character && (
                  <p>
                    Played by{" "}
                    <Link href={`/u/${author.username}`} className="hover:underline">
                      {author.username}
                    </Link>
                  </p>
                )}
                {!character && author.role !== "USER" && <p>{author.role === "ADMIN" ? "Admin" : "Moderator"}</p>}
                {faction && (
                  <p className="mt-0.5">
                    <Link href={`/factions/${faction.slug}`} className="inline-flex items-center gap-1.5 hover:underline">
                      <span className="size-2.5 shrink-0 rounded-[2px]" style={{ background: faction.color }} aria-hidden />
                      {faction.name}
                    </Link>
                  </p>
                )}
              </div>
            </div>
          </header>

          <div className="min-w-0 flex-1">
            <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-muted-foreground">
              <a href={`#post-${post.id}`} className="hover:underline">
                <TimeAgo date={post.createdAt} />
              </a>
              {post.editedAt && <span>edited</span>}
              {post.status !== "APPROVED" && (post.mine || !post.held) && <StatusTag status={post.status} />}
            </div>
            {combat && <CombatLogCard id={post.id} log={combat} fresh={now - post.createdAt.getTime() < 5 * 60_000} />}
            {post.content && <Story className={cn(combat && "mt-4")}>{post.content}</Story>}
            {post.held && <p className={cn("text-muted-foreground italic", combat && "mt-3")}>{HELD[post.held]}</p>}
            {post.modComment && (
              <div className="mt-5 rounded-md border border-gold/60 bg-gold/10 px-4 py-3">
                <p className="font-bold">
                  Moderator&rsquo;s note <span className="font-normal text-muted-foreground">{post.modCommentPublic ? "(everyone can see this)" : "(only you and the moderators see this)"}</span>
                </p>
                <p className="mt-1 whitespace-pre-line">{post.modComment}</p>
              </div>
            )}
            <PostTools
              post={{ id: post.id, mine: post.mine, status: post.status, content: post.content, modComment: post.modComment, modCommentPublic: post.modCommentPublic, kind: post.kind }}
              replyId={parentId ?? post.id}
              speaker={speaker}
              locked={locked}
            />
          </div>
        </div>
      </div>
    </article>
  );
}
