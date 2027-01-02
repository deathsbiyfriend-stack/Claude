"use client";
import { Ban, EllipsisVertical, Flag, IdCard, Mail } from "lucide-react";
import { useState } from "react";
import Link from "@/components/link";
import type { CommentView, Face as FaceType, PostView, ProfileView, StatusReel } from "@/lib/phone/view";
import { Bar, Body, Choices, Confirm, Empty, Face, More, Pill, Report, Said, Sheet, Shot, Tick, Trouble, Waiting } from "../bits";
import { useData, usePhone } from "../use-phone";
import { Held, PostCard, Who } from "./post";
import { FollowButton } from "./screens";
import { Viewer, WriteStatus } from "./status";

type Tab = "posts" | "replies" | "media" | "likes";
const TABS: [Tab, string][] = [
  ["posts", "Posts"],
  ["replies", "Replies"],
  ["media", "Media"],
  ["likes", "Likes"],
];
type Circle = "followers" | "following" | "mutuals";
const NOTHING: Record<Tab, string> = { posts: "No posts yet.", replies: "No comments yet.", media: "No pictures or videos yet.", likes: "No likes yet." };

export function Profile({ handle }: { handle: string }) {
  const { go, call, attempt, store, tell } = usePhone();
  const path = `pulse/accounts/${handle}`;
  const { data, error, reload } = useData<{ profile: ProfileView }>(path);
  const [tab, setTab] = useState<Tab>("posts");
  const [circle, setCircle] = useState<Circle | null>(null);
  const [menu, setMenu] = useState(false);
  const [blocking, setBlocking] = useState(false);
  const [report, setReport] = useState(false);
  const [status, setStatus] = useState(false);
  const [watch, setWatch] = useState(false);
  const p = data?.profile;
  const reels = useData<{ reels: StatusReel[] }>(p?.hasStatus ? `${path}/statuses` : null);
  if (!p)
    return (
      <>
        <Bar title={`@${handle}`} up="/phone/pulse" />
        <Body>{error ? <Trouble text={error} again={() => void reload()} /> : <Waiting />}</Body>
      </>
    );
  const { face, counts } = p;
  const ring = reels.data?.reels[0] ? (reels.data.reels[0].statuses.some((s) => !s.seen) ? "new" : "seen") : undefined;
  const stats: [string, number, Circle | null][] = [
    [counts.posts === 1 ? "Post" : "Posts", counts.posts, null],
    [counts.followers === 1 ? "Follower" : "Followers", counts.followers, "followers"],
    ["Following", counts.following, "following"],
    [counts.mutuals === 1 ? "Mutual" : "Mutuals", counts.mutuals, "mutuals"],
  ];
  const write = () => void attempt(() => call<{ id: string }>("messages/threads", { method: "POST", json: { handle: face.handle } })).then((r) => r && go(`/phone/messages/${r.id}`));
  return (
    <>
      <Bar
        title={
          <>
            {face.name} {face.verified && <Tick />}
          </>
        }
        up="/phone/pulse"
        right={
          (!p.mine || p.character) && (
            <button type="button" className="ph-tap" onClick={() => setMenu(true)} aria-label="More">
              <EllipsisVertical className="size-[1.3em]" />
            </button>
          )
        }
      />
      <Body>
        <div className="grid gap-[0.85em] px-[1em] pt-[0.4em] pb-[0.9em]">
          <div className="flex flex-wrap items-center gap-[1em]">
            {ring ? (
              <button type="button" className="rounded-full" onClick={() => setWatch(true)} aria-label={`${face.name}'s story`}>
                <Face face={face} size={78} ring={ring} />
              </button>
            ) : (
              <Face face={face} size={84} />
            )}
            <dl className="flex min-w-0 flex-1 basis-[13.5em] justify-between gap-[0.4em] px-[0.35em] text-center">
              {stats.map(([label, n, to]) => (
                <div key={label} className="relative flex flex-col-reverse">
                  <dt className="text-[0.78em] text-muted-foreground">{label}</dt>
                  <dd className="num text-[1.2em] leading-tight font-extrabold">
                    {to && n > 0 ? (
                      <button type="button" className="w-full rounded-sm underline-offset-4 after:absolute after:-inset-[0.3em] hover:underline" onClick={() => setCircle(to)} aria-label={`${n} ${label.toLowerCase()}. Show them.`}>
                        {n}
                      </button>
                    ) : (
                      n
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
          <div>
            <p className="ph-head text-[1.35em] leading-tight">{face.name}</p>
            <p className="flex flex-wrap items-center gap-x-[0.6em] gap-y-[0.3em] text-muted-foreground">
              @{face.handle}
              {p.following && p.followsMe ? <span className="ph-chip" data-on>Friends</span> : p.followsMe && <span className="ph-chip">Follows you</span>}
              {p.team && (
                <Link href={`/factions/${p.team.slug}`} className="ph-chip">
                  <i style={{ background: p.team.color }} aria-hidden />
                  {p.team.name}
                </Link>
              )}
              {face.desk && <span className="ph-chip">News desk</span>}
            </p>
          </div>
          {p.bio && (
            <p>
              <Said text={p.bio} />
            </p>
          )}
          <div className="flex flex-wrap gap-[0.5em]">
            {p.mine ? (
              <>
                <Pill onClick={() => go("/phone/settings")}>Edit profile</Pill>
                <Pill onClick={() => setStatus(true)}>Add a story</Pill>
              </>
            ) : p.blocked ? (
              <Pill onClick={() => void attempt(async () => (await call(`blocks/${face.handle}`, { method: "POST", json: { on: false } }), store.stale("")))}>Unblock</Pill>
            ) : (
              <>
                <FollowButton handle={face.handle} following={p.following} onChange={() => void store.load(path)} />
                <Pill onClick={write}>
                  <Mail className="size-[1.15em]" /> Message
                </Pill>
              </>
            )}
          </div>
        </div>
        <div role="tablist" aria-label={`${face.name} on Pulse`} className="ph-tabs ph-tabs-wide">
          {TABS.map(([key, label]) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>
              {label}
            </button>
          ))}
        </div>
        {p.closed && tab !== "likes" ? <Empty title={`Only friends see what ${face.name} posts`}>You are friends once you follow each other.</Empty> : <Tab key={tab} path={`${path}/${tab}`} tab={tab} />}
      </Body>
      <People open={circle !== null} onClose={() => setCircle(null)} path={circle && `${path}/${circle}`} title={circle === "followers" ? "Followers" : circle === "following" ? "Following" : "Mutuals"} />
      <WriteStatus open={status} onClose={() => (setStatus(false), void reload())} />
      {reels.data && reels.data.reels.length > 0 && <Viewer reels={reels.data.reels} at={watch ? 0 : null} onClose={() => (setWatch(false), store.stale(path))} />}
      <Sheet open={menu} onClose={() => setMenu(false)} title={`@${face.handle}`}>
        {p.character && (
          <Link href={`/characters/${p.character.id}`} className="ph-row">
            <span className="grid w-[1.6em] shrink-0 place-items-center">
              <IdCard className="size-[1.3em]" />
            </span>
            <span className="font-semibold">Open the character page</span>
          </Link>
        )}
        <Choices
          onDone={() => setMenu(false)}
          choices={[
            { label: p.blocked ? "Unblock" : `Block ${face.name}`, note: p.blocked ? undefined : "And every other character of the same player", icon: <Ban />, bad: !p.blocked, hide: p.mine || face.desk, do: () => (p.blocked ? void attempt(async () => (await call(`blocks/${face.handle}`, { method: "POST", json: { on: false } }), store.stale(""))) : setBlocking(true)) },
            { label: "Report their wallpaper", note: "If you have seen it, on a screenshot or a stream", icon: <Flag />, bad: true, hide: p.mine || face.desk, do: () => setReport(true) },
          ]}
        />
      </Sheet>
      <Report open={report} onClose={() => setReport(false)} what="their wallpaper" note="The moderators see a copy of it." send={(reason) => call(`pulse/accounts/${face.handle}/wallpaper/report`, { method: "POST", json: { reason } })} />
      <Confirm
        open={blocking}
        onClose={() => setBlocking(false)}
        title={`Block ${face.name}?`}
        about="You stop following each other. They cannot message you or answer your posts, with any of their characters, and you do not see theirs. They are not told. Groups you are both in go on as before."
        yes="Block them"
        bad
        act={async () => {
          await call(`blocks/${face.handle}`, { method: "POST", json: { on: true } });
          store.stale("");
          tell({ title: `${face.name} is blocked`, text: "You can undo it on this page." });
        }}
      />
    </>
  );
}

function Tab({ path, tab }: { path: string; tab: Tab }) {
  const { store, go } = usePhone();
  const { data, error, reload } = useData<{ posts?: PostView[]; replies?: (CommentView & { to: string })[]; more: boolean }>(path);
  if (error) return <Trouble text={error} again={() => void reload()} />;
  if (!data) return <Waiting rows={3} />;
  if (!(data.posts ?? data.replies)?.length) return <Empty title={NOTHING[tab]} />;
  if (tab === "media")
    return (
      <>
        <ul className="ph-grid">
          {data.posts!.flatMap((p) =>
            p.images.map((i) => (
              <li key={i.id}>
                <a href={`/phone/pulse/${p.id}`} onClick={(e) => (e.preventDefault(), go(`/phone/pulse/${p.id}`))} aria-label={i.alt || `Picture from a post by ${p.author.name}`}>
                  <Shot picture={i} sizes="140px" />
                </a>
              </li>
            )),
          )}
        </ul>
        <More on={data.more} load={() => store.more(path, "posts")} />
      </>
    );
  return (
    <>
      {data.posts?.map((p) => <PostCard key={p.id} post={p} />)}
      {data.replies?.map((r) => (
        <article key={r.id} className="ph-post cursor-pointer" onClick={(e) => !(e.target as Element).closest("a, button") && go(`/phone/pulse/${r.postId}`)}>
          <p className="text-[0.88em] text-muted-foreground">
            In answer to{" "}
            <a href={`/phone/pulse/${r.postId}`} onClick={(e) => (e.preventDefault(), go(`/phone/pulse/${r.postId}`))} className="font-semibold text-(--p-link)">
              @{r.to}
            </a>
          </p>
          <Who face={r.author} size={34} at={r.at} />
          {r.text && (
            <p>
              <Said text={r.text} />
            </p>
          )}
          {r.image && (
            <span className="block w-[8em] overflow-hidden rounded-md">
              <Shot picture={r.image} sizes="140px" />
            </span>
          )}
          <Held status={r.status} comment={r.comment} what="comment" />
        </article>
      ))}
      <More on={data.more} load={() => store.more(path, tab === "replies" ? "replies" : "posts")} />
    </>
  );
}

function People({ open, onClose, path, title }: { open: boolean; onClose: () => void; path: string | null; title: string }) {
  const { data } = useData<{ people: FaceType[] }>(path, 0);
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      {!data ? (
        <Waiting rows={3} />
      ) : (
        <ul>
          {data.people.map((f) => (
            <li key={f.id} className="px-[1.1em] py-[0.5em]">
              <Who face={f} />
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}
