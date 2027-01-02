"use client";
import { Bell, CheckCheck, Compass, Hash, House, MessageSquare, Plus, RefreshCw, Search, UserRound, X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useSocketEvent } from "@/components/providers/socket-provider";
import type { CommentView, Face as FaceType, NoteView, PostView, StatusReel } from "@/lib/phone/view";
import { LIMITS } from "@/lib/phone/words";
import { cn } from "@/lib/utils";
import { Ago, Bar, Body, Empty, Face, Grow, Left, More, PictureButton, Pill, Trouble, useUpload, Waiting } from "../bits";
import { Heartbeat } from "../home";
import { Glyph } from "../icons";
import { Swipe } from "../swipe";
import { useData, usePhone } from "../use-phone";
import { CommentThread, PostCard, Who } from "./post";
import { Strip } from "./status";

/** The five places Pulse has. */
export function PulseNav() {
  const { path, go, me } = usePhone();
  const own = `/phone/pulse/${me.handle}`;
  const items: [string, string, ReactNode, number?][] = [
    ["/phone/pulse", "Home", <House key="h" />],
    ["/phone/pulse/explore", "Explore", <Compass key="e" />],
    ["/phone/pulse/compose", "Write a post", <Plus key="c" strokeWidth={3} />],
    ["/phone/messages", "Messages", <MessageSquare key="m" />, me.unread.messages],
    [own, "Your profile", <UserRound key="p" />],
  ];
  return (
    <nav className="ph-nav" aria-label="Pulse">
      {items.map(([to, label, icon, n]) => (
        <a key={to} href={to} aria-label={n ? `${label}, ${n} unread` : label} aria-current={path === to ? "page" : undefined} data-main={to.endsWith("compose") || undefined} onClick={(e) => (e.preventDefault(), path === to ? document.querySelector(".ph-scroll")?.scrollTo({ top: 0, behavior: "smooth" }) : go(to))}>
          <span>{icon}</span>
          {n ? <i aria-hidden /> : null}
        </a>
      ))}
    </nav>
  );
}

const BellButton = () => {
  const { me, go } = usePhone();
  return (
    <button type="button" className="ph-tap relative" onClick={() => go("/phone/pulse/notifications")} aria-label={me.unread.pulse > 0 ? `Notifications, ${me.unread.pulse} new` : "Notifications"}>
      <Bell className="size-[1.4em]" />
      {me.unread.pulse > 0 && <span className="absolute top-[0.5em] right-[0.5em] size-[0.6em] rounded-full border-2 border-background bg-destructive" />}
    </button>
  );
};

/** Pulls a list down with a finger to ask for news. */
function usePull(refresh: () => Promise<unknown>) {
  const [pull, setPull] = useState(0);
  const [busy, setBusy] = useState(false);
  const start = useRef<number | null>(null);
  const run = useCallback(() => {
    setBusy(true);
    void Promise.all([refresh(), new Promise((r) => setTimeout(r, 450))]).finally(() => setBusy(false));
  }, [refresh]);
  return {
    pull,
    busy,
    run,
    on: {
      onTouchStart: (e: React.TouchEvent<HTMLDivElement>) => void (start.current = e.currentTarget.scrollTop <= 0 ? e.touches[0].clientY : null),
      onTouchMove: (e: React.TouchEvent<HTMLDivElement>) => {
        if (start.current === null) return;
        const by = e.touches[0].clientY - start.current;
        if (by < 0 || e.currentTarget.scrollTop > 0) return setPull(0);
        setPull(Math.min(90, by * 0.5));
      },
      onTouchEnd: () => {
        if (pull > 52) run();
        start.current = null;
        setPull(0);
      },
    },
  };
}

type FeedData = { posts: PostView[]; more: boolean; reels: StatusReel[]; beat: number[] };
const TABS = [
  ["everyone", "Everyone"],
  ["following", "Following"],
] as const;
let lastTab: (typeof TABS)[number][0] = "everyone";

export function Feed() {
  const { store, me, go, skin } = usePhone();
  const [tab, setTab] = useState(lastTab);
  const path = `pulse/feed?tab=${tab}`;
  const { data, error, reload } = useData<FeedData>(path, 15_000);
  const [fresh, setFresh] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const load = useCallback(() => (setFresh(0), store.load(path)), [store, path]);
  const pull = usePull(load);
  // Somebody else's new post waits behind a button, so that nothing moves under a thumb.
  useSocketEvent("pulse:new", (p) => {
    if (p.authorId === me.id) void load();
    else if (!store.get(path).data || !(store.get(path).data as FeedData).posts.some((x) => x.id === p.postId)) setFresh((n) => n + 1);
  });
  return (
    <>
      <Bar
        title={
          <span className="flex items-center gap-[0.3em]">
            <Glyph app="pulse" pixel={skin.icons === "pixel"} className="size-[1.15em] text-(--p-link)" /> Pulse
          </span>
        }
        big
        right={
          <>
            <button type="button" className="ph-tap" onClick={pull.run} aria-label="Look for new posts">
              <RefreshCw className={cn("size-[1.25em]", pull.busy && "animate-spin")} />
            </button>
            <BellButton />
          </>
        }
      >
        <div className="flex items-end gap-[1em] px-[1em]">
          <div role="tablist" aria-label="Whose posts" className="ph-tabs">
            {TABS.map(([key, label]) => (
              <button key={key} role="tab" type="button" aria-selected={tab === key} onClick={() => (setTab((lastTab = key)), setFresh(0))}>
                {label}
              </button>
            ))}
          </div>
          <Heartbeat hours={data?.beat ?? Array<number>(24).fill(0)} className="mb-[0.35em] h-[1.5em] min-w-0 flex-1 text-(--p-link)" />
        </div>
      </Bar>
      <Body ref={list} {...pull.on} data-testid="feed">
        <div className="ph-puller" style={{ height: pull.busy ? 46 : pull.pull }} aria-hidden>
          <RefreshCw className={cn("size-[1.4em]", pull.busy && "animate-spin")} style={{ transform: `rotate(${pull.pull * 4}deg)`, opacity: pull.busy ? 1 : pull.pull / 60 }} />
        </div>
        {fresh > 0 && (
          <button
            type="button"
            className="ph-fresh"
            onClick={() => {
              list.current?.scrollTo({ top: 0 });
              pull.run();
            }}
          >
            {fresh === 1 ? "1 new post" : `${fresh} new posts`}
          </button>
        )}
        {error ? (
          <Trouble text={error} again={() => void reload()} />
        ) : !data ? (
          <Waiting tall />
        ) : (
          <>
            <Strip reels={data.reels} />
            {data.posts.length === 0 ? (
              <Empty title="No posts yet. Follow some people or post something yourself.">
                <div className="flex flex-wrap justify-center gap-[0.6em]">
                  <Pill solid onClick={() => go("/phone/pulse/compose")}>
                    Write a post
                  </Pill>
                  <Pill onClick={() => go("/phone/pulse/explore")}>Find people</Pill>
                </div>
              </Empty>
            ) : (
              <div role="feed" aria-busy={pull.busy}>
                {data.posts.map((p) => (
                  <PostCard key={p.id} post={p} />
                ))}
              </div>
            )}
            <More on={data.more} load={() => store.more(path, "posts")} />
            {!data.more && data.posts.length > 5 && <p className="px-[1em] py-[2em] text-center text-[0.9em] text-muted-foreground">That is everything so far.</p>}
          </>
        )}
      </Body>
    </>
  );
}

export function PostScreen({ id }: { id: string }) {
  const { store, call, attempt } = usePhone();
  const { data, error, reload } = useData<{ post: PostView }>(`pulse/posts/${id}`);
  const path = `pulse/posts/${id}/comments`;
  const comments = useData<{ comments: CommentView[]; more: boolean }>(data ? path : null);
  const [text, setText] = useState("");
  const [image, setImage] = useState<{ id: string; src: string } | null>(null);
  /** The comment that is being answered, and not the post itself. */
  const [to, setTo] = useState<CommentView | null>(null);
  const [busy, setBusy] = useState(false);
  const upload = useUpload();
  const end = useRef<HTMLDivElement>(null);
  const loaded = data !== undefined;
  useEffect(() => {
    if (loaded && window.location.hash === "#comment") document.getElementById("ph-comment")?.focus();
  }, [loaded]);
  // Comments of others are asked for again while somebody is reading them.
  useEffect(() => {
    if (!loaded) return;
    const timer = setInterval(() => document.visibilityState === "visible" && void store.load(path), 20_000);
    return () => clearInterval(timer);
  }, [store, path, loaded]);

  const send = () => {
    setBusy(true);
    void attempt(() => call<{ comment: CommentView }>(path, { method: "POST", json: { content: text, image: image && { id: image.id }, answers: to?.id } })).then((r) => {
      setBusy(false);
      if (!r) return;
      setText("");
      setImage(null);
      setTo(null);
      const { comment } = r;
      const has = (list: CommentView[]) => list.some((c) => c.id === comment.id);
      // With pages still to come, the end of the list is not the end of the comments yet. An answer goes under what it answers.
      store.set<{ comments: CommentView[]; more: boolean }>(path, (d) =>
        comment.parentId ? { ...d, comments: d.comments.map((c) => (c.id === comment.parentId && !has(c.replies) ? { ...c, replies: [...c.replies, comment] } : c)) } : d.more || has(d.comments) ? d : { ...d, comments: [...d.comments, comment] },
      );
      if (comment.status === "APPROVED") store.post(id, (p) => ({ ...p, comments: p.comments + 1 }));
      requestAnimationFrame(() => (comment.parentId ? document.getElementById(`comment-${comment.id}`)?.scrollIntoView({ block: "center" }) : end.current?.scrollIntoView({ block: "end" })));
    });
  };
  const answer = (comment: CommentView) => {
    setTo(comment);
    document.getElementById("ph-comment")?.focus();
  };
  return (
    <>
      <Bar title="Post" up="/phone/pulse" />
      <Body>
        {error ? (
          <Trouble text={error} again={() => void reload()} />
        ) : !data ? (
          <Waiting rows={2} tall />
        ) : (
          <>
            <PostCard post={data.post} whole />
            {comments.data && comments.data.comments.length === 0 && <p className="px-[1em] py-[1.8em] text-center text-muted-foreground">{data.post.status === "APPROVED" ? "Nobody has said anything yet." : ""}</p>}
            <ul aria-label="Comments">
              {comments.data?.comments.map((c) => (
                <CommentThread
                  key={c.id}
                  comment={c}
                  onAnswer={data.post.status === "APPROVED" ? answer : null}
                  onGone={(gone) => {
                    // One with answers leaves a gap behind, which the server knows more about.
                    const empty = (x: CommentView) => x.replies.length + x.more === 0;
                    store.set<{ comments: CommentView[]; more: boolean }>(path, (d) => ({ ...d, comments: d.comments.filter((x) => x.id !== gone.id || !empty(x)).map((x) => (x.id === gone.parentId ? { ...x, replies: x.replies.filter((y) => y.id !== gone.id) } : x)) }));
                    void store.load(path);
                    if (to?.id === gone.id) setTo(null);
                    if (gone.status === "APPROVED") store.post(id, (p) => ({ ...p, comments: Math.max(0, p.comments - 1) }));
                  }}
                />
              ))}
            </ul>
            <More
              on={comments.data?.more ?? false}
              load={async () => {
                const last = comments.data!.comments.at(-1)!;
                const next = await call<{ comments: CommentView[]; more: boolean }>(`${path}?after=${last.id}`);
                store.set<{ comments: CommentView[]; more: boolean }>(path, (d) => ({ more: next.more, comments: [...d.comments, ...next.comments.filter((c) => !d.comments.some((x) => x.id === c.id))] }));
              }}
            />
            <div ref={end} />
          </>
        )}
      </Body>
      {data?.post.status === "APPROVED" && (
        <form
          className="ph-compose"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          {to && (
            <p className="flex items-center gap-[0.4em] pb-[0.35em] pl-[0.4em] text-[0.9em]">
              <span className="min-w-0 flex-1 truncate text-muted-foreground">
                Replying to <b className="text-foreground">{to.author.name}</b>
                {to.text && `: ${to.text}`}
              </span>
              <button type="button" className="ph-tap" onClick={() => setTo(null)} aria-label="Reply to the post instead">
                <X className="size-[1.1em]" />
              </button>
            </p>
          )}
          {image && (
            <Chip onRemove={() => setImage(null)}>
              {/* eslint-disable-next-line @next/next/no-img-element -- a tiny preview of a file we already have */}
              <img src={image.src} alt="" className="h-[3.6em] rounded-sm" />
            </Chip>
          )}
          <div className="flex items-end gap-[0.4em]">
            {upload.pick("Picture for your comment", (r) => setImage(r.image))}
            <PictureButton onClick={upload.open} busy={upload.busy} />
            <Grow id="ph-comment" value={text} onChange={(e) => setText(e.target.value)} maxLength={LIMITS.comment} aria-label="Write a comment" placeholder={`Reply to ${(to ?? data.post).author.name}`} max={5} className="flex-1" />
            <Left used={text.length} most={LIMITS.comment} />
            <Pill type="submit" solid disabled={busy || upload.busy || (!text.trim() && !image)}>
              Send
            </Pill>
          </div>
        </form>
      )}
    </>
  );
}
export const Chip = ({ children, onRemove }: { children: ReactNode; onRemove: () => void }) => (
  <div className="mb-[0.5em] flex items-center gap-[0.4em]">
    {children}
    <button type="button" className="ph-tap" onClick={onRemove} aria-label="Take it off">
      <X className="size-[1.2em]" />
    </button>
  </div>
);

type ExploreData = { posts: PostView[]; tags: { tag: string; posts: number }[]; people: { face: FaceType; why?: string }[]; today?: boolean };
const Head = ({ children }: { children: ReactNode }) => <h2 className="ph-head px-[0.9em] pt-[1.1em] pb-[0.4em] text-[1.15em]">{children}</h2>;

/** Everything said about one thread. The forum links here from the thread itself. */
function About({ thread }: { thread: string }) {
  const { go } = usePhone();
  const { data, error, reload } = useData<{ posts: PostView[] }>(`pulse/explore?thread=${thread}`, 15_000);
  const about = data?.posts[0]?.attached?.title;
  return (
    <>
      <Bar title={about ?? "About a thread"} sub={about && "What people say about it"} up="/phone/pulse/explore" />
      <Body>
        {error ? (
          <Trouble text={error} again={() => void reload()} />
        ) : !data ? (
          <Waiting />
        ) : (
          <>
            {data.posts.map((p) => (
              <PostCard key={p.id} post={p} />
            ))}
            {data.posts.length === 0 && <Empty title="Nobody has said a word about it" />}
            <div className="grid justify-items-center py-[1.6em]">
              <Pill solid onClick={() => go(`/phone/pulse/compose?thread=${thread}`)}>
                Say something about it
              </Pill>
            </div>
          </>
        )}
      </Body>
    </>
  );
}

export function Explore() {
  const thread = useSearchParams().get("thread");
  return thread ? <About thread={thread} /> : <Everything />;
}
function Everything() {
  const { go } = usePhone();
  const given = useSearchParams().get("q") ?? "";
  const [q, setQ] = useState(given);
  const [asked, setAsked] = useState(given.trim());
  const wrote = useRef(given);
  // A tag somebody taps while this is already open changes the address, and nothing else.
  useEffect(() => {
    if (given === wrote.current) return;
    wrote.current = given;
    setQ(given);
    setAsked(given.trim());
  }, [given]);
  useEffect(() => {
    if (q.trim() === wrote.current.trim()) return;
    const timer = setTimeout(() => {
      wrote.current = q.trim();
      setAsked(q.trim());
      go(q.trim() ? `/phone/pulse/explore?q=${encodeURIComponent(q.trim())}` : "/phone/pulse/explore", { replace: true });
    }, 280);
    return () => clearTimeout(timer);
  }, [q, go]);
  const path = asked ? `pulse/explore?q=${encodeURIComponent(asked)}` : "pulse/explore";
  const { data, error, reload } = useData<ExploreData>(path, 15_000);
  const found = data && data.posts.length + data.people.length + data.tags.length > 0;
  return (
    <>
      <Bar>
        <div className="px-[0.9em] pt-[0.6em] pb-[0.8em]">
          <div className="ph-search">
            <Search className="size-[1.15em] shrink-0" aria-hidden />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} maxLength={80} placeholder="People, posts or #tags" aria-label="Search Pulse" enterKeyHint="search" />
          </div>
        </div>
      </Bar>
      <Body>
        {error ? (
          <Trouble text={error} again={() => void reload()} />
        ) : !data ? (
          <Waiting />
        ) : !found ? (
          <Empty title={asked ? `Nothing for “${asked}”` : "Nothing to show yet"}>{asked ? "Try a shorter word, a handle, or a #tag." : "Once people post and follow each other, it turns up here."}</Empty>
        ) : (
          <>
            {data.people.length > 0 && (
              <section aria-label={asked ? "Accounts" : "People you may know"}>
                <Head>{asked ? "Accounts" : "People to follow"}</Head>
                <ul>
                  {data.people.map(({ face: f, why }) => (
                    <li key={f.id} className="flex items-center gap-[0.6em] px-[1em] py-[0.5em]">
                      <div className="min-w-0 flex-1">
                        <Who face={f} note={why} />
                      </div>
                      {!asked && <FollowButton handle={f.handle} following={false} />}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {data.tags.length > 0 && (
              <section aria-label="Hashtags">
                <Head>{asked ? "Hashtags" : "Talked about"}</Head>
                <ul className="flex flex-wrap gap-[0.5em] px-[1em] pb-[0.5em]">
                  {data.tags.map((t) => (
                    <li key={t.tag}>
                      <button type="button" className="ph-pill" onClick={() => setQ(`#${t.tag}`)}>
                        <Hash className="size-[1em]" />
                        {t.tag} <span className="num font-normal text-muted-foreground">{t.posts}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {data.posts.length > 0 && (
              <section aria-label={asked ? "Posts" : "Popular posts"}>
                <Head>{asked ? "Posts" : data.today ? "Popular today" : "Popular this week"}</Head>
                {data.posts.map((p) => (
                  <PostCard key={p.id} post={p} />
                ))}
              </section>
            )}
          </>
        )}
      </Body>
    </>
  );
}

export function FollowButton({ handle, following, onChange }: { handle: string; following: boolean; onChange?: (r: { following: boolean; mutual: boolean }) => void }) {
  const { call, attempt, store } = usePhone();
  const [on, setOn] = useState(following);
  const [was, setWas] = useState(following);
  if (was !== following) {
    setWas(following);
    setOn(following);
  }
  return (
    <Pill
      solid={!on}
      aria-pressed={on}
      onClick={() => {
        const next = !on;
        setOn(next);
        void attempt(() => call<{ following: boolean; mutual: boolean }>(`pulse/follows/${handle}`, { method: "POST", json: { on: next } })).then((r) => {
          if (!r) return setOn(!next);
          store.stale("pulse/feed");
          store.stale("pulse/accounts");
          onChange?.(r);
        });
      }}
    >
      {on ? "Following" : "Follow"}
    </Pill>
  );
}

const SAID: Record<NoteView["type"], (n: NoteView) => string> = {
  LIKE: () => "liked your post",
  COMMENT: () => "commented on your post",
  REPLY: () => "replied to your comment",
  FOLLOW: () => "follows you now",
  DM: (n) => (n.story ? "replied to your story" : n.text ? `wrote in ${n.text}` : "sent you a message"),
  STATUS_LIKE: () => "liked your story",
  POST_APPROVED: () => "Your post is up",
  POST_DENIED: () => "A moderator took something of yours down",
  MENTION: () => "mentioned you",
};
/** One line for a banner. */
export const noteLine = (n: NoteView) => SAID[n.type](n);

export function Notes() {
  const { store, call, attempt, go, recount, me } = usePhone();
  const { data, error, reload } = useData<{ notes: NoteView[]; more: boolean }>("notifications");
  const mark = (test: (n: NoteView) => boolean) => store.set<{ notes: NoteView[] }>("notifications", (d) => ({ ...d, notes: d.notes.map((n) => (test(n) ? { ...n, read: true } : n)) }));
  const drop = (note: NoteView) => {
    store.set<{ notes: NoteView[] }>("notifications", (d) => ({ ...d, notes: d.notes.filter((n) => n.id !== note.id) }));
    void attempt(async () => {
      try {
        await call(`notifications/${note.id}`, { method: "DELETE" });
        recount();
      } finally {
        store.touch("notifications");
      }
    });
  };
  return (
    <>
      <Bar
        title="Notifications"
        up="/phone/pulse"
        right={
          <Pill
            quiet
            disabled={me.unread.pulse === 0}
            onClick={() =>
              void attempt(async () => {
                mark((n) => n.type !== "DM");
                await call("notifications/read-all", { method: "POST" });
                recount();
              })
            }
          >
            <CheckCheck className="size-[1.2em]" /> Mark all as read
          </Pill>
        }
      />
      <Body>
        {error ? (
          <Trouble text={error} again={() => void reload()} />
        ) : !data ? (
          <Waiting />
        ) : data.notes.length === 0 ? (
          <Empty title="Nothing yet">Likes, comments, follows and mentions turn up here.</Empty>
        ) : (
          <ul>
            {data.notes.map((n) => (
              <li key={n.id}>
                <Swipe className="ph-swipe-row" onGone={() => drop(n)} label="Remove this notification">
                  <a
                    href={n.href}
                    className="ph-note"
                    data-new={!n.read || undefined}
                    onClick={(e) => {
                      e.preventDefault();
                      if (!n.read && n.type !== "DM") {
                        mark((x) => x.id === n.id);
                        void call(`notifications/${n.id}/read`, { method: "POST" }).then(recount, () => undefined);
                      }
                      go(n.href);
                    }}
                  >
                    {n.actor ? <Face face={n.actor} size={40} /> : <span className="ph-note-mark"><Bell className="size-[1.2em]" /></span>}
                    <span className="min-w-0 flex-1">
                      <span className="block leading-snug">
                        {n.actor && <b>{n.actor.name} </b>}
                        {noteLine(n)}
                        <Ago at={n.at} className="ml-[0.5em] text-[0.86em] whitespace-nowrap text-muted-foreground" />
                      </span>
                      {n.text && n.type !== "DM" && <span className="mt-[0.15em] line-clamp-2 text-[0.92em] text-muted-foreground">{n.text}</span>}
                    </span>
                    {!n.read && <span className="mt-[0.5em] size-[0.6em] shrink-0 rounded-full bg-(--p-link)" aria-label="New" />}
                  </a>
                </Swipe>
              </li>
            ))}
            <li>
              <More on={data.more} load={() => store.more("notifications", "notes")} />
            </li>
          </ul>
        )}
      </Body>
    </>
  );
}
