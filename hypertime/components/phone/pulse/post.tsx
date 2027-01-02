"use client";
import { BookImage, BookOpen, EllipsisVertical, Flag, Heart, Hourglass, Link2, Lock, MessageCircle, Reply, Share2, Trash2, Waypoints } from "lucide-react";
import { useState, type MouseEvent, type ReactNode } from "react";
import { PlaceLine } from "@/components/atlas/place-line";
import Link from "@/components/link";
import type { CommentView, Face as FaceType, Picture, PollView, PostView } from "@/lib/phone/view";
import { cn } from "@/lib/utils";
import { Ago, Choices, Confirm, Face, Lightbox, Report, Said, Sheet, Shot, Tick } from "../bits";
import { Film } from "../film";
import { useNow, usePhone } from "../use-phone";

/** A name that leads to a profile, wherever it turns up. */
export function Who({ face, size = 42, at, ring, note }: { face: FaceType; size?: number; at?: string; note?: string; ring?: "new" | "seen" }) {
  const { go } = usePhone();
  const to = `/phone/pulse/${face.handle}`;
  return (
    <a href={to} onClick={(e) => (e.preventDefault(), e.stopPropagation(), go(to))} className="flex min-w-0 items-center gap-[0.7em]">
      <Face face={face} size={size} ring={ring} />
      <span className="min-w-0 leading-tight">
        <span className="flex items-center gap-[0.25em]">
          <b className="truncate">{face.name}</b>
          {face.verified && <Tick />}
        </span>
        <span className="flex gap-[0.4em] text-[0.88em] text-muted-foreground">
          <span className="truncate">@{face.handle}</span>
          {at && (
            <>
              <span aria-hidden>·</span>
              <Ago at={at} className="shrink-0" />
            </>
          )}
          {note && <span className="truncate">· {note}</span>}
        </span>
      </span>
    </a>
  );
}

export function Pictures({ pictures }: { pictures: Picture[] }) {
  const [at, setAt] = useState<number | null>(null);
  if (pictures.length === 0) return null;
  const [one] = pictures;
  if (one.video) return <Film picture={one} />;
  return (
    <>
      <div className="ph-shots" data-n={pictures.length}>
        {pictures.map((p, i) => (
          <button
            key={p.id}
            type="button"
            className="overflow-hidden"
            // One picture keeps its own shape, within reason. More of them share a square grid.
            style={pictures.length === 1 ? { aspectRatio: Math.min(1.9, Math.max(0.8, one.width / one.height)) } : undefined}
            onClick={(e) => (e.stopPropagation(), setAt(i))}
            aria-label={p.alt ? `Open the picture: ${p.alt}` : `Open picture ${i + 1} of ${pictures.length}`}
          >
            <Shot picture={p} />
          </button>
        ))}
      </div>
      <Lightbox pictures={pictures} at={at} onClose={() => setAt(null)} onMove={setAt} />
    </>
  );
}

const left = (until: string, now: number) => {
  const h = Math.max(0, (new Date(until).getTime() - now) / 3_600_000);
  return h < 1 ? `${Math.max(1, Math.round(h * 60))} min left` : h < 48 ? `${Math.round(h)} h left` : `${Math.round(h / 24)} days left`;
};
export function Poll({ poll, onVote }: { poll: PollView; onVote: (optionId: string) => void }) {
  const now = useNow();
  const over = poll.closed || (now > 0 && new Date(poll.closesAt).getTime() <= now);
  const shown = poll.mine !== null || over;
  const best = Math.max(1, ...poll.options.map((o) => o.votes ?? 0));
  return (
    <div className="grid gap-[0.45em]" onClick={(e) => e.stopPropagation()}>
      {poll.options.map((o) => {
        const share = poll.total === 0 ? 0 : Math.round((100 * (o.votes ?? 0)) / poll.total);
        return shown ? (
          <div key={o.id} className="ph-option" data-mine={poll.mine === o.id || undefined} data-best={(o.votes ?? 0) === best || undefined}>
            <span className="ph-share" style={{ width: `${share}%` }} />
            <span className="relative min-w-0 flex-1">{o.label}</span>
            <span className="num relative font-bold">
              {share}%<span className="sr-only">, {o.votes ?? 0} votes{poll.mine === o.id ? ", your answer" : ""}</span>
            </span>
          </div>
        ) : (
          <button key={o.id} type="button" className="ph-option" onClick={() => onVote(o.id)}>
            {o.label}
          </button>
        );
      })}
      <p className="num text-[0.86em] text-muted-foreground" suppressHydrationWarning>
        {poll.total} {poll.total === 1 ? "vote" : "votes"} · {over ? "closed" : now ? left(poll.closesAt, now) : ""}
      </p>
    </div>
  );
}

/** Only its writer sees these: nobody else is sent a post that waits or was taken down. */
export function Held({ status, comment, what }: { status: string; comment: string | null; what: string }) {
  if (status === "APPROVED") return null;
  return (
    <p className="flex gap-[0.5em] rounded-md border border-dashed px-[0.75em] py-[0.5em] text-[0.88em]">
      <Hourglass className="mt-[0.15em] size-[1.1em] shrink-0" aria-hidden />
      <span>{status === "PENDING" ? `Only you can see this ${what} until a moderator has read it.` : `A moderator took this ${what} down${comment ? `: ${comment}` : "."}`}</span>
    </p>
  );
}

const compact = new Intl.NumberFormat("en-US", { notation: "compact" });

export function PostCard({ post, whole }: { post: PostView; /** On a page of its own. */ whole?: boolean }) {
  const { go, call, store, attempt, tell, back, me } = usePhone();
  const [menu, setMenu] = useState(false);
  const [report, setReport] = useState(false);
  const [remove, setRemove] = useState(false);
  const [beat, setBeat] = useState(0);
  const to = `/phone/pulse/${post.id}`;
  const open = (e: MouseEvent) => {
    if (whole || (e.target as Element).closest("a, button, [role=dialog]") || window.getSelection()?.toString()) return;
    go(to);
  };

  const like = () => {
    const on = !post.liked;
    if (on) setBeat((n) => n + 1);
    store.post(post.id, (p) => ({ ...p, liked: on, likes: Math.max(0, p.likes + (on ? 1 : -1)) }));
    void attempt(() => call<{ liked: boolean; likes: number }>(`pulse/posts/${post.id}/like`, { method: "POST", json: { on } })).then((r) => store.post(post.id, (p) => (r ? { ...p, ...r } : { ...p, liked: !on, likes: Math.max(0, p.likes + (on ? -1 : 1)) })));
  };
  const vote = (optionId: string) =>
    void attempt(() => call<{ poll: PollView }>(`pulse/polls/${post.poll!.id}/vote`, { method: "POST", json: { optionId } })).then((r) => (r ? store.post(post.id, (p) => ({ ...p, poll: r.poll })) : store.stale(`pulse/posts/${post.id}`)));
  const link = () => `${window.location.origin}${to}`;
  const copy = () => navigator.clipboard?.writeText(link()).then(() => tell({ title: "Copied", text: "The link to this post is ready to paste." }), () => tell({ title: "Could not copy it", text: link(), bad: true }));
  const share = () => ("share" in navigator && matchMedia("(pointer: coarse)").matches ? navigator.share({ title: `${post.author.name} on Pulse`, url: link() }).catch(() => undefined) : copy());

  return (
    <article className={cn("ph-post", !whole && "cursor-pointer")} onClick={open} aria-label={`${post.author.name}: ${post.text.slice(0, 60)}`}>
      <div className="flex items-start gap-[0.4em]">
        <div className="min-w-0 flex-1">
          <Who face={post.author} at={whole ? undefined : post.at} />
        </div>
        {post.friends && <Lock className="mt-[0.35em] size-[1.05em] text-muted-foreground" aria-label="Only friends can see this" />}
        <button type="button" className="ph-tap -mt-[0.3em] -mr-[0.5em]" onClick={() => setMenu(true)} aria-label="What you can do with this post">
          <EllipsisVertical className="size-[1.2em]" />
        </button>
      </div>
      {post.text && (
        <p className={whole ? "text-[1.12em]" : undefined}>
          <Said text={post.text} />
        </p>
      )}
      <Pictures pictures={post.images} />
      {post.poll && <Poll poll={post.poll} onVote={vote} />}
      {post.attached && (
        <Link href={post.attached.href} className="ph-attached">
          <span className="ph-attached-mark">{post.attached.kind === "event" ? <Waypoints /> : post.attached.kind === "comic" ? <BookImage /> : <BookOpen />}</span>
          <span className="min-w-0 flex-1 leading-snug">
            <span className="block truncate font-bold">{post.attached.title}</span>
            <span className="block truncate text-[0.88em] text-muted-foreground">{post.attached.about}</span>
          </span>
        </Link>
      )}
      {post.place && <PlaceLine place={post.place} className="text-[0.88em] font-semibold text-muted-foreground" />}
      <Held status={post.status} comment={post.comment} what="post" />
      {whole && (
        <time dateTime={post.at} className="block text-[0.88em] text-muted-foreground" suppressHydrationWarning>
          {new Date(post.at).toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short" })}
        </time>
      )}
      <div className="ph-acts">
        <button type="button" onClick={like} aria-pressed={post.liked} disabled={post.status !== "APPROVED"} aria-label={`${post.liked ? "Take back your like" : "Like"}. ${post.likes} ${post.likes === 1 ? "like" : "likes"}`} data-on={post.liked || undefined}>
          <span key={beat} className={beat > 0 ? "ph-pop" : undefined}>
            <Heart className={cn("size-[1.25em]", post.liked && "fill-current")} />
          </span>
          <span className="num">{post.likes > 0 && compact.format(post.likes)}</span>
        </button>
        <button type="button" onClick={() => (whole ? document.getElementById("ph-comment")?.focus() : go(`${to}#comment`))} aria-label={`Comment. ${post.comments} so far`}>
          <MessageCircle className="size-[1.25em]" />
          <span className="num">{post.comments > 0 && compact.format(post.comments)}</span>
        </button>
        <button type="button" onClick={() => void share()} aria-label="Share the link to this post" disabled={post.friends}>
          <Share2 className="size-[1.2em]" />
        </button>
      </div>

      <Sheet open={menu} onClose={() => setMenu(false)} title={`${post.author.name}'s post`}>
        <Choices
          onDone={() => setMenu(false)}
          choices={[
            { label: "Copy the link", icon: <Link2 />, do: () => void copy(), hide: post.friends },
            { label: "Delete this post", icon: <Trash2 />, bad: true, do: () => setRemove(true), hide: !post.mine },
            { label: "Report this post", icon: <Flag />, bad: true, do: () => setReport(true), hide: post.mine || post.author.id === me.id },
          ]}
        />
      </Sheet>
      <Report open={report} onClose={() => setReport(false)} what="this post" note="It goes to the moderators with a copy of the post. Whoever wrote it is not told that it was you." send={(reason) => call(`pulse/posts/${post.id}/report`, { method: "POST", json: { reason } })} />
      <Confirm
        open={remove}
        onClose={() => setRemove(false)}
        title="Delete this post?"
        about="Its pictures, video, comments and likes go with it, and nobody can bring them back."
        yes="Delete it"
        bad
        act={async () => {
          await call(`pulse/posts/${post.id}`, { method: "DELETE" });
          store.post(post.id, () => null);
          store.stale("photos");
          if (whole) back("/phone/pulse");
        }}
      />
    </article>
  );
}

/** One comment, or one answer to it. */
function CommentCard({ comment, onGone, onAnswer, children }: { comment: CommentView; onGone: () => void; /** Null when nobody can answer here. */ onAnswer: ((to: CommentView) => void) | null; children?: ReactNode }) {
  const { call } = usePhone();
  const [menu, setMenu] = useState(false);
  const [report, setReport] = useState(false);
  const [remove, setRemove] = useState(false);
  if (comment.gone)
    return (
      <li className="ph-post">
        <p className="text-[0.93em] text-muted-foreground italic">This comment was deleted.</p>
        {children}
      </li>
    );
  return (
    <li className={comment.parentId ? "ph-answer" : "ph-post"} id={`comment-${comment.id}`}>
      <div className="flex items-start gap-[0.4em]">
        <div className="min-w-0 flex-1">
          <Who face={comment.author} size={comment.parentId ? 28 : 34} at={comment.at} />
        </div>
        <button type="button" className="ph-tap -mt-[0.3em] -mr-[0.5em]" onClick={() => setMenu(true)} aria-label="What you can do with this comment">
          <EllipsisVertical className="size-[1.2em]" />
        </button>
      </div>
      {(comment.text || comment.answers) && (
        <p>
          {comment.answers && <Named face={comment.answers} />} {comment.text && <Said text={comment.text} />}
        </p>
      )}
      <Pictures pictures={comment.image ? [comment.image] : []} />
      <Held status={comment.status} comment={comment.comment} what="comment" />
      {onAnswer && comment.status === "APPROVED" && (
        <button type="button" className="ph-reply" onClick={() => onAnswer(comment)} aria-label={`Reply to ${comment.author.name}`}>
          <Reply className="size-[1.15em]" /> Reply
        </button>
      )}
      {children}
      <Sheet open={menu} onClose={() => setMenu(false)} title={`${comment.author.name}'s comment`}>
        <Choices
          onDone={() => setMenu(false)}
          choices={[
            { label: `Reply to ${comment.author.name}`, icon: <Reply />, do: () => onAnswer?.(comment), hide: !onAnswer || comment.status !== "APPROVED" },
            { label: "Copy the words", icon: <Link2 />, do: () => void navigator.clipboard?.writeText(comment.text), hide: !comment.text },
            { label: "Delete this comment", icon: <Trash2 />, bad: true, do: () => setRemove(true), hide: !comment.mine },
            { label: "Report this comment", icon: <Flag />, bad: true, do: () => setReport(true), hide: comment.mine },
          ]}
        />
      </Sheet>
      <Report open={report} onClose={() => setReport(false)} what="this comment" note="It goes to the moderators with a copy of the comment. Whoever wrote it is not told that it was you." send={(reason) => call(`pulse/comments/${comment.id}/report`, { method: "POST", json: { reason } })} />
      <Confirm open={remove} onClose={() => setRemove(false)} title="Delete this comment?" about={comment.replies.length + comment.more > 0 ? "Nobody can bring it back. The replies to it stay." : "Nobody can bring it back."} yes="Delete it" bad act={async () => (await call(`pulse/comments/${comment.id}`, { method: "DELETE" }), onGone())} />
    </li>
  );
}
function Named({ face }: { face: FaceType }) {
  const { go } = usePhone();
  const to = `/phone/pulse/${face.handle}`;
  return (
    <a href={to} className="font-semibold text-(--p-link)" onClick={(e) => (e.preventDefault(), go(to))}>
      @{face.handle}
    </a>
  );
}

/** A comment with its answers under it: the first two, and the others when somebody asks for them. */
export function CommentThread({ comment, onGone, onAnswer }: { comment: CommentView; /** It, or an answer under it, is gone. */ onGone: (gone: CommentView) => void; onAnswer: ((to: CommentView) => void) | null }) {
  const { call, attempt } = usePhone();
  const [extra, setExtra] = useState<CommentView[]>([]);
  const [busy, setBusy] = useState(false);
  const known = new Set(comment.replies.map((r) => r.id));
  const replies = [...comment.replies, ...extra.filter((r) => !known.has(r.id))].sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
  const left = comment.replies.length + comment.more - replies.length;
  const load = () => {
    setBusy(true);
    const last = replies.at(-1);
    void attempt(() => call<{ replies: CommentView[] }>(`pulse/comments/${comment.id}/replies${last ? `?after=${last.id}` : ""}`)).then((r) => {
      setBusy(false);
      if (r) setExtra((all) => [...all, ...r.replies.filter((x) => !all.some((y) => y.id === x.id))]);
    });
  };
  return (
    <CommentCard comment={comment} onGone={() => onGone(comment)} onAnswer={onAnswer}>
      {(replies.length > 0 || left > 0) && (
        <ul className="ph-answers" aria-label={`Replies to ${comment.gone ? "a deleted comment" : comment.author.name}`}>
          {replies.map((r) => (
            <CommentCard
              key={r.id}
              comment={r}
              onAnswer={onAnswer}
              onGone={() => {
                setExtra((all) => all.filter((x) => x.id !== r.id));
                onGone(r);
              }}
            />
          ))}
          {left > 0 && (
            <li>
              <button type="button" className="ph-reply" disabled={busy} onClick={load}>
                {busy ? "Loading" : `Show ${left} more ${left === 1 ? "reply" : "replies"}`}
              </button>
            </li>
          )}
        </ul>
      )}
    </CommentCard>
  );
}
