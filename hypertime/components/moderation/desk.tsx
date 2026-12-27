"use client";
import { AnimatePresence, motion } from "framer-motion";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import Link from "@/components/link";
import { api, errorMessage } from "@/lib/client";
import { categoryLabel } from "@/lib/codex-labels";
import type { LogEntry, Queue } from "@/lib/moderation-queue";
import { cn } from "@/lib/utils";
import { Portrait } from "../avatar";
import { BoosterMark } from "../boosters/mark";
import { EmptyState } from "../page-header";
import { Story } from "../story";
import { TimeAgo } from "../time-ago";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import { useViewer } from "../viewer-context";
import { ImmunityDesk } from "./immunity-desk";
import { ReviewForm, type ReviewAction } from "./review-form";
import { SheetReview } from "./sheet-review";

type Kind = "CHARACTER" | "POST" | "CODEX" | "CARD_PICTURE";
type Item = { key: string; id: string; seen?: Date; title: string; by: string; ownerId: string | null; since: Date; image: string | null; /** The tier of whoever sent it in, which only decides how soon it is read. */ booster?: number; body: ReactNode; released?: boolean; comment?: string | null };

const DONE: Partial<Record<ReviewAction, string>> = { APPROVE: "Approved", DENY: "Sent back", RELEASE_COMMENT: "Comment is showing in the thread", HIDE_COMMENT: "Comment hidden from the thread" };

export function Desk({ queue, log, tab }: { queue: Queue; log: LogEntry[]; tab: string }) {
  const characters: Item[] = queue.characters.map((c) => ({
    key: `${c.id}:${+new Date(c.updatedAt)}`,
    id: c.id,
    seen: c.updatedAt,
    title: c.alias || c.name,
    by: c.user.username,
    ownerId: c.userId,
    since: c.submittedAt,
    booster: c.user.boosterTier,
    image: c.portraitUrl,
    body: <SheetReview character={c} />,
  }));
  const posts: Item[] = queue.posts.map((p) => ({
    key: `${p.id}:${+new Date(p.updatedAt)}`,
    id: p.id,
    seen: p.updatedAt,
    title: p.thread.title,
    by: p.character ? `${p.author.username} as ${p.character.alias || p.character.name}` : p.author.username,
    ownerId: p.authorId,
    since: p.createdAt,
    image: p.character?.portraitUrl ?? null,
    released: p.modCommentPublic,
    comment: p.modComment,
    body: (
      <div>
        <h2 className="display text-4xl [overflow-wrap:anywhere]">
          <Link href={`/threads/${p.thread.id}#post-${p.id}`} className="hover:underline">
            {p.thread.title}
          </Link>
        </h2>
        <p className="mt-2 mb-6 text-muted-foreground">
          {p.kind === "COMBAT" ? "Narration for a turn" : p.isOpening ? "Starts a thread" : "A reply"} on {p.board}, by{" "}
          <Link href={`/u/${p.author.username}`} className="font-bold text-foreground hover:underline">
            {p.author.username}
          </Link>
          {p.character && (
            <>
              {" "}
              as{" "}
              <Link href={`/characters/${p.character.id}`} className="font-bold text-foreground hover:underline">
                {p.character.alias || p.character.name}
              </Link>
            </>
          )}
          .
        </p>
        <Story>{p.content}</Story>
      </div>
    ),
  }));
  const codex: Item[] = queue.codex.map((e) => ({
    key: e.id,
    id: e.id,
    title: e.title,
    by: e.importedBy ? `Imported by ${e.importedBy.username}` : "Imported",
    ownerId: null,
    since: e.createdAt,
    image: e.imageUrl,
    body: (
      <div>
        <h2 className="display text-4xl [overflow-wrap:anywhere]">{e.title}</h2>
        <p className="mt-2 text-muted-foreground">
          {categoryLabel(e.category)}.{" "}
          <Link href={`/codex/${e.id}`} className="inline-link">
            Read and edit the whole draft
          </Link>
        </p>
        <p className="mt-5 max-w-[65ch] font-prose text-lg leading-relaxed">{e.summary}</p>
      </div>
    ),
  }));

  const pictures: Item[] = queue.pictures.map((p) => ({
    key: p.id,
    id: p.id,
    title: p.character.alias || p.character.name,
    by: p.character.user.username,
    ownerId: p.character.user.id,
    booster: p.character.user.boosterTier,
    since: p.createdAt,
    image: p.file,
    body: (
      <div>
        <h2 className="display text-4xl [overflow-wrap:anywhere]">
          <Link href={`/characters/${p.character.id}`} className="hover:underline">
            {p.character.alias || p.character.name}
          </Link>
        </h2>
        <p className="mt-2 mb-5 text-muted-foreground">
          A picture for their card, from{" "}
          <Link href={`/u/${p.character.user.username}`} className="font-bold text-foreground hover:underline">
            {p.character.user.username}
          </Link>
          .
        </p>
        <Image src={p.file} alt={p.alt || "No description was written"} width={p.width} height={p.height} sizes="(min-width: 1280px) 40rem, 90vw" className="max-h-[70vh] w-auto rounded-md" />
        <p className="mt-3 text-muted-foreground">{p.alt ? `Described as: ${p.alt}` : "They did not describe it."}</p>
      </div>
    ),
  }));

  const tabs = [
    { value: "characters", label: "Characters", count: queue.totals.characters },
    { value: "posts", label: "Posts", count: queue.totals.posts },
    { value: "codex", label: "Codex", count: queue.totals.codex },
    { value: "pictures", label: "Pictures", count: queue.totals.pictures },
    { value: "immunity", label: "Immunity", count: queue.totals.immunities },
    { value: "log", label: "Log", count: 0 },
  ];
  const start = tabs.some((t) => t.value === tab) ? tab : (tabs.find((t) => t.count > 0)?.value ?? "characters");

  return (
    <Tabs defaultValue={start}>
      <TabsList className="mb-8 max-sm:h-auto! max-sm:w-full max-sm:flex-wrap max-sm:justify-start max-sm:[&_button]:h-9 max-sm:[&_button]:flex-auto max-sm:[&_button]:px-2">
        {tabs.map((t) => (
          <TabsTrigger key={t.value} value={t.value}>
            {t.label}
            {t.count > 0 && <span className="num ml-2 rounded-full bg-gold px-1.5 text-sm font-extrabold text-[#0b1437]">{t.count}</span>}
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent value="characters">
        <Triage kind="CHARACTER" items={characters} empty="No characters are waiting" />
      </TabsContent>
      <TabsContent value="posts">
        <Triage kind="POST" items={posts} empty="No posts are waiting" />
      </TabsContent>
      <TabsContent value="codex">
        <Triage kind="CODEX" items={codex} empty="No drafts are waiting" />
      </TabsContent>
      <TabsContent value="pictures">
        <Triage kind="CARD_PICTURE" items={pictures} empty="No card pictures are waiting" />
      </TabsContent>
      <TabsContent value="immunity">
        <ImmunityDesk requests={queue.immunities} />
      </TabsContent>
      <TabsContent value="log">
        <Log log={log} />
      </TabsContent>
    </Tabs>
  );
}

/** Queue on the left, the thing itself on the right. A decision takes it off the list at once and opens the next one. */
function Triage({ kind, items, empty }: { kind: Kind; items: Item[]; empty: string }) {
  const router = useRouter();
  const viewer = useViewer();
  const [handled, setHandled] = useState<string[]>([]);
  const [gone, remove] = useOptimistic(handled, (keys, key: string) => [...keys, key]);
  const [, start] = useTransition();
  const [chosen, setChosen] = useState<string | null>(null);
  const left = items.filter((i) => !gone.includes(i.key));
  const current = left.find((i) => i.id === chosen) ?? left[0];

  const act = (item: Item, action: ReviewAction, comment: string) =>
    start(async () => {
      const decides = action === "APPROVE" || action === "DENY";
      if (decides) remove(item.key);
      try {
        await api("/api/moderation/action", { json: { targetType: kind, targetId: item.id, action, comment: comment || undefined, seen: decides ? item.seen : undefined } });
        if (decides) setHandled((keys) => [...keys, item.key]);
        toast.success(`${DONE[action]}: ${item.title}`);
      } catch (e) {
        toast.error(errorMessage(e));
      }
      router.refresh();
    });

  if (!current) return <EmptyState title={empty}>New submissions show up here by themselves.{kind === "CHARACTER" && " To take back an approval, open the character’s page and press Reject."}</EmptyState>;
  const own = current.ownerId === viewer?.id && viewer?.role !== "ADMIN";

  return (
    <div className="grid grid-cols-1 gap-x-10 gap-y-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <ul className="space-y-1.5 max-lg:flex max-lg:gap-1.5 max-lg:space-y-0 max-lg:overflow-x-auto max-lg:pb-2" aria-label="Waiting">
        <AnimatePresence initial={false}>
          {left.map((i) => (
            <motion.li key={i.id} layout exit={{ opacity: 0, x: -40 }} transition={{ duration: 0.2 }} className="max-lg:w-60 max-lg:shrink-0">
              <button
                type="button"
                aria-current={i.id === current.id}
                onClick={() => setChosen(i.id)}
                className={cn("flex w-full items-center gap-3 rounded-md border-2 border-transparent bg-card p-2 text-left outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60", i.id === current.id && "border-gold bg-accent")}
              >
                <Portrait src={i.image} name={i.title} className="w-11 shrink-0" sizes="44px" />
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 leading-tight font-bold">
                    <span className="truncate">{i.title}</span>
                    <BoosterMark tier={i.booster ?? 0} className="text-xs" />
                  </span>
                  <span className="block truncate text-sm text-muted-foreground">{i.by}</span>
                  <TimeAgo date={i.since} className="block text-sm text-muted-foreground" />
                </span>
              </button>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      <article key={current.key} className="grid grid-cols-1 min-w-0 gap-x-10 gap-y-8 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="min-w-0">{current.body}</div>
        <div className="xl:sticky xl:top-24 xl:self-start">
          {own ? (
            <p className="rounded-md bg-card p-4 text-lg">This one is yours, so another moderator has to review it.</p>
          ) : (
            <div className="rounded-md bg-card p-4">
              <ReviewForm
                onReview={(action, comment) => act(current, action, comment)}
                released={current.released}
                startingComment={current.released ? (current.comment ?? "") : ""}
                commentHint={
                  kind === "CODEX"
                    ? "Optional when you approve, required when you deny. Kept in the log."
                    : kind === "POST"
                      ? "Optional when you approve, required when you deny. Only the author sees it, unless you release it to the thread."
                      : undefined
                }
              />
            </div>
          )}
        </div>
      </article>
    </div>
  );
}

const VERB: Record<string, string> = {
  APPROVE: "approved",
  DENY: "sent back",
  RELEASE_COMMENT: "released a comment on",
  HIDE_COMMENT: "hid a comment on",
  LOCK: "locked",
  UNLOCK: "unlocked",
  PIN: "pinned",
  UNPIN: "unpinned",
  END_FIGHT: "ended the fight in",
  BAN: "banned",
  UNBAN: "lifted the ban on",
  RESET_LINK: "made a password reset link for",
  SET_STATS: "set the attributes of",
  UNRANK: "took the ranking place of",
  RANK: "gave a ranking place back to",
  REMOVE_BANNER: "took down the banner of",
  REMOVE_POST: "removed a post in",
  REMOVE_THREAD: "removed the thread",
  CLEAN_CARD: "took something off the card of",
  GIVE_TROPHY: "gave a trophy to",
  TAKE_TROPHY: "took a trophy back from",
  BOOSTER_ADJUST: "changed the booster perks of",
  REMOVE_WANTED: "took a wish off the wanted list for",
  REJECT: "rejected",
  SWAP_WEAKNESS: "approved new weaknesses for",
  GRANT_IMMUNITY: "gave a first yes to an immunity for",
  CONFIRM_IMMUNITY: "confirmed an immunity for",
  DENY_IMMUNITY: "turned down an immunity for",
  END_IMMUNITY: "ended the immunity of",
  DISCORD_CONFIG_SET: "chose the Discord",
};

function Log({ log }: { log: LogEntry[] }) {
  if (log.length === 0) return <EmptyState title="Nothing in the log yet">Every decision a moderator makes is kept here.</EmptyState>;
  return (
    <ul className="max-w-4xl divide-y border-y">
      {log.map((a) => (
        <li key={a.id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-3">
          <div className="min-w-0 flex-1 basis-80">
            <p>
              <Link href={`/u/${a.moderator}`} className="font-bold hover:underline">
                {a.moderator}
              </Link>{" "}
              {VERB[a.action] ?? a.action.toLowerCase()}{" "}
              {a.target ? (
                <Link href={a.target.href} className="inline-link">
                  {a.target.title}
                </Link>
              ) : (
                <span className="text-muted-foreground">something since deleted</span>
              )}
            </p>
            {a.comment && <p className="mt-0.5 text-muted-foreground">{a.comment}</p>}
          </div>
          <TimeAgo date={a.createdAt} className="shrink-0 text-sm text-muted-foreground" />
        </li>
      ))}
    </ul>
  );
}
