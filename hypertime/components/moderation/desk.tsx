"use client";
import { AnimatePresence, motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import Link from "@/components/link";
import { api, errorMessage, paidNote } from "@/lib/client";
import { categoryLabel } from "@/lib/codex-labels";
import type { ComicQueue } from "@/lib/comics/desk";
import type { LogEntry, Queue } from "@/lib/moderation-queue";
import type { PhoneQueue } from "@/lib/phone/desk";
import { cn } from "@/lib/utils";
import { Portrait } from "../avatar";
import { BoosterMark } from "../boosters/mark";
import { EmptyState } from "../page-header";
import { TimeAgo } from "../time-ago";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import { useViewer } from "../viewer-context";
import { AdReview, NoPrizeReview, NothingFromTheRack, PictureReview, ReportedLetters, RunReview, USES } from "./comic-review";
import { PinIcon } from "../atlas/pin-icon";
import { PinReview } from "../atlas/pin-review";
import { EventReview } from "./event-review";
import { ImmunityDesk } from "./immunity-desk";
import { ScaleDesk } from "./scale-desk";
import { PhoneDesk } from "./phone-desk";
import { ReviewForm, type ReviewAction } from "./review-form";
import { SheetReview } from "./sheet-review";
import { ThreatReview } from "./threat-review";

type Kind = "CHARACTER" | "NPC" | "THREAT_FILE" | "CODEX" | "TIMELINE_EVENT" | "COMIC_RUN" | "COMIC_COVER" | "COMIC_AD" | "NO_PRIZE" | "MAP_PIN";
type Item = { key: string; /** Where one list holds two kinds of thing. */ kind?: Kind; id: string; seen?: Date; title: string; by: string; ownerId: string | null; since: Date; image: string | null; /** In place of a picture. */ mark?: ReactNode; /** The tier of whoever sent it in, which only decides how soon it is read. */ booster?: number; body: ReactNode };

const DONE: Record<ReviewAction, string> = { APPROVE: "Approved", DENY: "Sent back" };

export function Desk({ queue, phone, comics, log, tab }: { queue: Queue; phone: { queue: PhoneQueue; count: number }; comics: { queue: ComicQueue; counts: { comics: number; comicArt: number; noPrizes: number } }; log: LogEntry[]; tab: string }) {
  const viewer = useViewer();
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
    body: <SheetReview character={c} admin={viewer?.role === "ADMIN"} />,
  }));
  const npcs: Item[] = queue.npcs.map((c) => ({
    key: `${c.id}:${+new Date(c.updatedAt)}`,
    id: c.id,
    seen: c.updatedAt,
    title: c.alias || c.name,
    by: c.user.username,
    ownerId: c.userId,
    since: c.submittedAt,
    booster: c.user.boosterTier,
    image: c.portraitUrl,
    body: <SheetReview character={c} admin={viewer?.role === "ADMIN"} strength={{ of: c.strongest, range: c.range, fits: c.fits }} />,
  }));
  const threats: Item[] = queue.files.map((f) => ({
    key: `${f.id}:${+new Date(f.updatedAt)}`,
    id: f.id,
    seen: f.updatedAt,
    title: f.character.name,
    by: f.owner.username,
    ownerId: f.owner.id,
    since: f.submittedAt,
    booster: f.owner.boosterTier,
    image: f.character.portraitUrl,
    body: <ThreatReview row={f} />,
  }));
  const events: Item[] = queue.events.map((e) => ({
    key: `${e.id}:${+new Date(e.updatedAt)}`,
    id: e.id,
    seen: e.updatedAt,
    title: e.title,
    by: e.author.username,
    ownerId: e.author.id,
    since: e.updatedAt,
    booster: e.author.boosterTier,
    image: e.characters[0]?.portraitUrl ?? null,
    body: <EventReview event={e} />,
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

  const pins: Item[] = queue.pins.map((p) => ({
    key: `${p.id}:${+new Date(p.updatedAt)}`,
    id: p.id,
    seen: p.updatedAt,
    title: p.name,
    by: p.owner?.username ?? "Nobody",
    ownerId: p.owner?.id ?? null,
    since: p.createdAt,
    booster: p.boosterTier,
    image: null,
    mark: <span className="grid aspect-[4/5] w-11 shrink-0 place-items-center rounded-sm text-[#0b1220]" style={{ background: p.color ?? "#ffc629" }}><PinIcon icon={p.icon} className="size-6" /></span>,
    body: <PinReview pin={p} />,
  }));

  const rack = comics.queue;
  const runs: Item[] = rack.runs.map((r) => ({
    key: `${r.id}:${+new Date(r.updatedAt)}`,
    id: r.id,
    seen: r.updatedAt,
    title: r.title,
    by: r.owner.username,
    ownerId: r.owner.id,
    since: r.submittedAt ?? r.updatedAt,
    booster: r.owner.boosterTier,
    image: r.cover?.src ?? null,
    body: <RunReview run={r} />,
  }));
  const art: Item[] = [
    ...rack.pictures.map((p): Item => ({ key: `${p.id}:${+new Date(p.updatedAt)}`, kind: "COMIC_COVER", id: p.id, seen: p.updatedAt, title: p.alt || `A picture ${USES[p.use]}`, by: p.owner.username, ownerId: p.owner.id, since: p.createdAt, booster: p.owner.boosterTier, image: p.file, body: <PictureReview picture={p} /> })),
    ...rack.ads.map((a): Item => ({ key: `${a.id}:${+new Date(a.updatedAt)}`, kind: "COMIC_AD", id: a.id, seen: a.updatedAt, title: a.headline, by: a.run.owner.username, ownerId: a.run.owner.id, since: a.createdAt, booster: a.run.owner.boosterTier, image: a.picture?.file ?? null, body: <AdReview ad={a} /> })),
  ];
  const noPrizes: Item[] = rack.noPrizes.map((p) => ({ key: p.id, id: p.id, title: `${p.run.title}${p.issue ? ` #${p.issue.issueNumber}` : ""}`, by: p.reporter.username, ownerId: p.reporter.id, since: p.createdAt, booster: p.reporter.boosterTier, image: null, body: <NoPrizeReview prize={p} /> }));

  const tabs = [
    { value: "characters", label: "Characters", count: queue.totals.characters },
    { value: "npcs", label: "NPCs", count: queue.totals.npcs },
    { value: "nemesis", label: "Nemesis", count: queue.totals.files },
    { value: "timeline", label: "Time Stream", count: queue.totals.events },
    { value: "codex", label: "Codex", count: queue.totals.codex },
    { value: "immunity", label: "Immunity", count: queue.totals.immunities },
    { value: "scales", label: "Scales", count: queue.totals.scales },
    { value: "phone", label: "Phone", count: phone.count },
    { value: "comics", label: "Comics", count: comics.counts.comics },
    { value: "comic-art", label: "Comic art", count: comics.counts.comicArt },
    { value: "no-prizes", label: "No-Prizes", count: comics.counts.noPrizes },
    { value: "maps", label: "Atlas", count: queue.totals.pins },
    { value: "log", label: "Log", count: 0 },
  ];
  const start = tabs.some((t) => t.value === tab) ? tab : (tabs.find((t) => t.count > 0)?.value ?? "characters");

  return (
    <Tabs defaultValue={start}>
      <TabsList className="mb-8 h-auto! max-w-full flex-wrap justify-start max-sm:w-full [&_button]:h-9 [&_button]:px-2.5 max-sm:[&_button]:flex-auto max-sm:[&_button]:px-2">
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
      <TabsContent value="npcs">
        <Triage kind="NPC" items={npcs} empty="No NPCs are waiting" />
      </TabsContent>
      <TabsContent value="nemesis">
        <Triage kind="THREAT_FILE" items={threats} empty="No threat files are waiting" />
      </TabsContent>
      <TabsContent value="timeline">
        <Triage kind="TIMELINE_EVENT" items={events} empty="No events are waiting" />
      </TabsContent>
      <TabsContent value="codex">
        <Triage kind="CODEX" items={codex} empty="No drafts are waiting" />
      </TabsContent>
      <TabsContent value="immunity">
        <ImmunityDesk requests={queue.immunities} />
      </TabsContent>
      <TabsContent value="scales">
        <ScaleDesk requests={queue.scales} viewer={viewer && { id: viewer.id, admin: viewer.role === "ADMIN" }} />
      </TabsContent>
      <TabsContent value="phone">
        <PhoneDesk queue={phone.queue} />
      </TabsContent>
      <TabsContent value="comics">
        <ReportedLetters letters={rack.letters} />
        {runs.length > 0 ? <Triage kind="COMIC_RUN" items={runs} empty="" /> : rack.letters.length === 0 && <NothingFromTheRack />}
      </TabsContent>
      <TabsContent value="comic-art">
        <Triage kind="COMIC_COVER" items={art} empty="No pictures or ads are waiting" />
      </TabsContent>
      <TabsContent value="no-prizes">
        <Triage kind="NO_PRIZE" items={noPrizes} empty="No mistakes have been reported" />
      </TabsContent>
      <TabsContent value="maps">
        <Triage kind="MAP_PIN" items={pins} empty="No addresses are waiting" />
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
      remove(item.key);
      try {
        const paid = await api<{ coins?: number }>("/api/moderation/action", { json: { targetType: kind === "NPC" ? "CHARACTER" : (item.kind ?? kind), targetId: item.id, action, comment: comment || undefined, seen: item.seen } });
        setHandled((keys) => [...keys, item.key]);
        toast.success(`${DONE[action]}: ${item.title}`, paidNote(paid));
      } catch (e) {
        toast.error(errorMessage(e));
      }
      router.refresh();
    });

  if (!current) return <EmptyState title={empty}>New submissions show up here by themselves.{kind === "CHARACTER" && " To take back an approval, open the character’s page and press Reject."}{kind === "NPC" && " Players who already wrote enough here do not have to wait, so theirs go up at once."}</EmptyState>;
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
                {i.mark ?? <Portrait src={i.image} name={i.title} className="w-11 shrink-0" sizes="44px" />}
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
                commentHint={kind === "CODEX" ? "Optional when you approve, required when you deny. Kept in the log." : undefined}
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
  PUT_BACK: "put back up",
  RELEASE_COMMENT: "released a comment on",
  HIDE_COMMENT: "hid a comment on",
  LOCK: "locked",
  UNLOCK: "unlocked",
  THREAD_SELF_LOCK: "closed their own thread",
  THREAD_MOD_LOCK: "locked",
  THREAD_UNLOCK: "unlocked",
  PIN: "pinned",
  UNPIN: "unpinned",
  END_FIGHT: "ended the fight in",
  BAN: "banned",
  ATLAS_MOVE: "moved on the Atlas:",
  THREAD_PLACE: "set the scene of",
  MAP_PIN_EDIT: "changed the address",
  MAP_PIN_DELETE: "took an address off the map:",
  MAP_REGION_CREATE: "put on the map:",
  MAP_REGION_EDIT: "changed the place",
  MAP_REGION_DELETE: "took a place off the map:",
  MAP_INCIDENT_CREATE: "put up a notice on the map:",
  MAP_INCIDENT_DELETE: "took down a notice on the map:",
  UNBAN: "lifted the ban on",
  NPC_DELETE: "deleted the NPC",
  NPC_TRANSFER: "moved the NPC",
  NPC_ADOPT: "found a new player for the NPC",
  NPC_HARD_DELETE: "erased the NPC",
  NEMESIS_DESIGNATE: "chose their Nemesis:",
  NEMESIS_UNDESIGNATE: "let their Nemesis stand down:",
  NEMESIS_FILE_CREATE: "wrote a threat file for",
  NEMESIS_FILE_EDIT: "changed the threat file of",
  NEMESIS_FILE_DELETE: "deleted the threat file of",
  RESET_LINK: "made a password reset link for",
  SET_STATS: "set the attributes of",
  UNRANK: "moved out of the ranking:",
  RANK: "put back in the ranking:",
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
  SET_SCALE: "set the scale of",
  GRANT_SCALE: "gave another scale to",
  DENY_SCALE: "kept the scale of",
  SHIFT_SCALE: "changed somebody’s size in a fight in",
  ALL_OUT: "went all out on somebody much smaller in",
  TIMELINE_EVENT_CREATE: "added to the Time Stream",
  TIMELINE_EVENT_APPROVE: "approved the event",
  TIMELINE_EVENT_DENY: "sent back the event",
  TIMELINE_EVENT_DELETE: "took this off the Time Stream:",
  TIMELINE_FIXED_POINT_CREATE: "made a Fixed Point of",
  TIMELINE_FIXED_POINT_EDIT: "changed the Fixed Point",
  TIMELINE_ERA_EDIT: "changed the era",
  TIMELINE_FLASHPOINT_CREATE: "added the Flashpoint",
  TIMELINE_BRANCH_CREATE: "opened the branch",
  TIMELINE_BRANCH_ARCHIVE: "archived the branch",
  DISCORD_CONFIG_SET: "chose the Discord",
  PULSE_UP: "let onto Pulse",
  PULSE_DOWN: "took off Pulse",
  PULSE_BACK: "put back on Pulse",
  ...Object.fromEntries(
    (["DM", "GROUP", "WALLPAPER", "PULSE"] as const).flatMap((k) => [
      [`${k}_REPORT_WARN`, "gave a warning over"],
      [`${k}_REPORT_BAN`, "gave a ban over"],
      [`${k}_REPORT_REMOVE`, "took down what was reported:"],
      [`${k}_REPORT_DISMISS`, "dismissed a report about"],
    ]),
  ),
  PHONE_VERIFY: "gave the tick on Pulse to",
  PHONE_UNVERIFY: "took the tick on Pulse from",
  PHONE_RESERVE: "kept back a handle:",
  PHONE_RELEASE: "freed up a handle:",
  PHONE_DESK: "added a news desk:",
  PHONE_DESK_EDIT: "changed the news desk",
  PHONE_DESK_CLOSE: "closed the news desk",
  COMIC_DELETE: "took a comic off the rack:",
  COMIC_HARD_DELETE: "erased a comic:",
  COMIC_ISSUE_REMOVE: "took an issue out of",
  COMIC_LETTER_REMOVE: "removed a letter:",
  COMIC_LETTER_KEEP: "let a reported letter stay in",
  COMIC_ORDER_REMOVE: "removed the reading order",
  COMIC_ORDER_OFFICIAL: "made this reading order official:",
  COMIC_ORDER_UNOFFICIAL: "made this reading order unofficial:",
  COMIC_TRADE_REMOVE: "removed the trade paperback",
  COMIC_PICK: "put on the newsstand:",
  COMIC_UNPICK: "took off the newsstand:",
  NO_PRIZE_AWARD: "gave a No-Prize for",
  NO_PRIZE_DECLINE: "turned down a No-Prize for",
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
