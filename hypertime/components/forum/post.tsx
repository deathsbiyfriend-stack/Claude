import Link from "@/components/link";
import type { ThreadPost } from "@/lib/thread-view";
import { cn } from "@/lib/utils";
import { Portrait, UserAvatar } from "../avatar";
import { SpokenBox } from "../cards/post-box";
import { PostCard } from "../cards/post-card";
import { CombatLogCard } from "../combat/combat-log-card";
import { BossLogCard } from "../nemesis/boss-log-card";
import { StatusTag } from "../page-header";
import { SkirmishLogCard } from "../skirmish/log-card";
import { Story } from "../story";
import { TimeAgo } from "../time-ago";
import { PostTools } from "./post-tools";

/**
 * `now` comes from the server so a turn is only "fresh", and animated, for a few minutes. `lead` is a character's
 * first post in the thread, which gets their whole card. The ones after it make do with a smaller one.
 */
export function Post({ post, now, locked, parentId, nested, lead }: { post: ThreadPost; now: number; locked: boolean; parentId?: string; nested?: boolean; lead?: boolean }) {
  const { character, author } = post;
  // An NPC can be deleted, and later erased for good. What they said stays.
  const deleted = Boolean(character?.isNpc && character.droppedAt);
  const speaker = character ? character.alias || character.name : post.nobody ? "Unknown character" : author.username;
  const combat = post.kind === "COMBAT" && post.combatLog;
  const fresh = now - post.createdAt.getTime() < 5 * 60_000;

  return (
    <article id={`post-${post.id}`} className="scroll-mt-24 target:[&>div]:outline-2 target:[&>div]:outline-offset-2 target:[&>div]:outline-gold" aria-label={`Post by ${speaker}`}>
      <SpokenBox id={deleted ? undefined : character?.id} className={nested ? "p-4 sm:p-5" : "p-4 sm:p-6"}>
        <div className={cn("flex flex-col gap-x-7 gap-y-4", !nested && "sm:flex-row")}>
          {character?.stats && !deleted ? (
            <header className={cn("shrink-0", !nested && (lead ? "sm:w-48 lg:w-60" : "sm:w-36"))}>
              <PostCard id={character.id} variant="strip" className={cn(!nested && "sm:hidden")} />
              {!nested && (
                <div className="max-sm:hidden sm:sticky sm:top-20">
                  <PostCard id={character.id} variant={lead ? "full" : "mini"} />
                </div>
              )}
            </header>
          ) : (
            <header className={cn("flex shrink-0 gap-3.5", !nested && "sm:w-36 sm:flex-col sm:gap-2.5")}>
              {deleted || post.nobody ? (
                <span className="grayscale">
                  <Portrait src={character?.portraitUrl} name={speaker} className="w-15" sizes="60px" />
                </span>
              ) : (
                <UserAvatar user={author} size={nested ? 52 : 60} />
              )}
              <div className="min-w-0 space-y-1.5">
                <p className={cn("leading-none font-extrabold [font-stretch:78%] [overflow-wrap:anywhere]", nested ? "text-xl" : "text-2xl")}>
                  {post.nobody ? (
                    <span className="text-muted-foreground">{speaker}</span>
                  ) : (
                    <Link href={character ? `/characters/${character.id}` : `/u/${author.username}`} className="hover:underline">
                      {deleted ? <s className="text-muted-foreground">{speaker}</s> : speaker}
                    </Link>
                  )}
                </p>
                {deleted && <p className="text-sm leading-snug text-muted-foreground">(deleted)</p>}
                {!character && !post.nobody && author.role !== "USER" && <p className="text-sm leading-snug text-muted-foreground">{author.role === "ADMIN" ? "Admin" : "Moderator"}</p>}
              </div>
            </header>
          )}

          <div className="min-w-0 flex-1">
            <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-muted-foreground">
              <a href={`#post-${post.id}`} className="hover:underline">
                <TimeAgo date={post.createdAt} />
              </a>
              {(character || post.nobody) && (
                <span>
                  {character && !character.isNpc ? "Played" : "Written"} by{" "}
                  <Link href={`/u/${author.username}`} className="font-semibold hover:underline">
                    {author.username}
                  </Link>
                </span>
              )}
              {post.editedAt && <span>edited</span>}
              {post.status !== "APPROVED" && (post.mine || !post.held) && <StatusTag status={post.status} />}
            </div>
            {combat && (combat.version === 3 ? <SkirmishLogCard id={post.id} log={combat} fresh={fresh} /> : combat.version === 2 ? <BossLogCard id={post.id} log={combat} fresh={fresh} /> : <CombatLogCard id={post.id} log={combat} fresh={fresh} />)}
            {post.content && <Story className={cn(combat && "mt-4")}>{post.content}</Story>}
            {post.held && <p className={cn("text-muted-foreground italic", combat && "mt-3")}>A moderator asked for changes to this post.</p>}
            {post.modComment && (
              <div className="mt-5 rounded-md border border-gold/60 bg-gold/10 px-4 py-3">
                <p className="font-bold">
                  Moderator&rsquo;s note <span className="font-normal text-muted-foreground">{post.modCommentPublic ? "(everyone can see this)" : "(only you and the moderators see this)"}</span>
                </p>
                <p className="mt-1 whitespace-pre-line">{post.modComment}</p>
              </div>
            )}
            <PostTools
              post={{ id: post.id, mine: post.mine, status: post.status, content: post.content, modComment: post.modComment, modCommentPublic: post.modCommentPublic, kind: post.kind, isOpening: post.isOpening }}
              replyId={parentId ?? post.id}
              speaker={speaker}
              author={author.username}
              characterId={character?.id ?? null}
              locked={locked}
            />
          </div>
        </div>
      </SpokenBox>
    </article>
  );
}
