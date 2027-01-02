"use client";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import Link from "@/components/link";
import { api, useRequest } from "@/lib/client";
import type { PhoneQueue, PulseItem, ReportItem } from "@/lib/phone/desk";
import type { SavedMessage } from "@/lib/phone/reports";
import { cn } from "@/lib/utils";
import { UserAvatar } from "../avatar";
import { BoosterMark } from "../boosters/mark";
import { Field, FormError, selectClass } from "../field";
import { EmptyState } from "../page-header";
import { TimeAgo } from "../time-ago";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import { useViewer } from "../viewer-context";
import { ReviewForm } from "./review-form";

const KINDS = { DM_REPORT: "A message", GROUP_REPORT: "A group", WALLPAPER_REPORT: "A wallpaper", PULSE_REPORT: "On Pulse" } as const;
const REMOVE = { DM_REPORT: "Delete the message", GROUP_REPORT: null, WALLPAPER_REPORT: "Take it down", PULSE_REPORT: "Take it down" } as const;
const NOUN = { post: "Posts", comment: "Comments", status: "Stories" } as const;

/** Everything from the phone: what players have reported, and what waits to go on Pulse while an admin has asked for that. */
export function PhoneDesk({ queue }: { queue: PhoneQueue }) {
  const lists = [
    { value: "reports", label: "Reports", count: queue.reports.length },
    { value: "post", label: NOUN.post, count: queue.posts.length },
    { value: "comment", label: NOUN.comment, count: queue.comments.length },
    { value: "status", label: NOUN.status, count: queue.statuses.length },
  ];
  const [chosen, setChosen] = useState<string | null>(null);
  const here = chosen ?? lists.find((l) => l.count > 0)?.value ?? "reports";
  const pulse = here === "post" ? queue.posts : here === "comment" ? queue.comments : queue.statuses;
  return (
    <div className="space-y-6">
      {(queue.readFirst || lists.slice(1).some((l) => l.count > 0)) && (
        <div role="group" aria-label="What to look at" className="flex flex-wrap gap-1.5">
          {lists.map((l) => (
            <button
              key={l.value}
              type="button"
              aria-pressed={l.value === here}
              onClick={() => setChosen(l.value)}
              className={cn("min-h-10 rounded-md border-2 border-input bg-card px-3.5 font-semibold outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60", l.value === here && "border-gold bg-accent")}
            >
              {l.label} <span className="num text-muted-foreground">{l.count}</span>
            </button>
          ))}
        </div>
      )}
      {here === "reports" ? (
        queue.reports.length === 0 ? (
          <EmptyState title="Nothing from the phone has been reported">Messages are private. You only ever see one here when somebody in the chat reports it, and then a copy of it from that moment.</EmptyState>
        ) : (
          <ul className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {queue.reports.map((r) => (
              <Report key={r.id} report={r} />
            ))}
          </ul>
        )
      ) : pulse.length === 0 ? (
        <EmptyState title="Nothing is waiting">{NOUN[here as keyof typeof NOUN]} show up here by themselves.</EmptyState>
      ) : (
        <ul className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {pulse.map((p) => (
            <Waiting key={p.id} item={p} />
          ))}
        </ul>
      )}
    </div>
  );
}

const Card = ({ children }: { children: ReactNode }) => <li className="min-w-0 space-y-4 self-start rounded-md bg-card p-5">{children}</li>;
const Player = ({ name }: { name: string | null }) =>
  name ? (
    <Link href={`/u/${name}`} className="font-semibold hover:underline">
      {name}
    </Link>
  ) : (
    <span>somebody who left</span>
  );
/** A picture that is part of a report opens on its own, at its own size. A video plays right here, and one on YouTube is a link. */
function Pictures({ files }: { files: string[] }) {
  if (files.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {files.map((f, i) =>
        /\.(mp4|webm)$/.test(f) ? (
          <video key={f} src={f} controls playsInline preload="metadata" className="h-64 max-w-full rounded-md bg-black" aria-label="Video from the report" />
        ) : f.startsWith("https://www.youtube.com/") ? (
          <a key={f} href={f} target="_blank" rel="noreferrer" className="inline-link self-center">
            Watch it on YouTube
          </a>
        ) : (
        <a key={f} href={f} target="_blank" rel="noreferrer" className="block rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/60">
          {/* eslint-disable-next-line @next/next/no-img-element -- evidence, as it was sent, and never on a public page */}
          <img src={f} alt={`Picture ${i + 1} from the report`} loading="lazy" className="h-40 max-w-full rounded-md object-contain" />
        </a>
        ),
      )}
    </div>
  );
}

function Said({ message: m, whole }: { message: SavedMessage; /** Shown by itself, and not in a row of others. */ whole?: boolean }) {
  if (m.system) return <p className="text-sm text-muted-foreground">{m.text}</p>;
  return (
    <div className={cn("rounded-md bg-background px-4 py-3", whole && "text-lg")}>
      <p className="text-sm text-muted-foreground">
        <b className="text-foreground">{m.by.name}</b> @{m.by.handle}, played by <Player name={m.by.player} /> · <TimeAgo date={m.at} />
      </p>
      {m.text && <p className="mt-1 [overflow-wrap:anywhere] whitespace-pre-line">{m.text}</p>}
      {m.image && (
        <div className="mt-2">
          <Pictures files={[m.image]} />
        </div>
      )}
      {(m.isDeleted || m.editCount > 0) && (
        <p className="mt-1.5 text-sm font-semibold">
          {[m.isDeleted && "Deleted before it was reported", m.editCount > 0 && `Edited ${m.editCount === 1 ? "once" : `${m.editCount} times`}`].filter(Boolean).join(". ")}.
        </p>
      )}
      {m.edits.length > 0 && (
        <details className="mt-1.5 text-base">
          <summary className="cursor-pointer text-sm font-semibold text-muted-foreground">What it said before</summary>
          <ol className="mt-2 space-y-2 border-l-2 pl-3">
            {m.edits.map((e) => (
              <li key={e.until}>
                <p className="[overflow-wrap:anywhere] whitespace-pre-line">{e.text}</p>
                <p className="text-sm text-muted-foreground">
                  Until <TimeAgo date={e.until} />
                </p>
              </li>
            ))}
          </ol>
        </details>
      )}
    </div>
  );
}

function Report({ report: r }: { report: ReportItem }) {
  const router = useRouter();
  const viewer = useViewer();
  const { run, pending, error, fields } = useRequest();
  const s = r.snapshot;
  const people = s.what === "group" ? [...new Map([...s.chat.people, ...s.messages.map((m) => m.by)].filter((p) => p.userId && p.player).map((p) => [p.userId!, p])).values()] : [];
  const [who, setWho] = useState(r.reported?.id ?? "");
  const [comment, setComment] = useState("");
  const [days, setDays] = useState("7");
  const mine = r.reported?.id === viewer?.id && viewer?.role !== "ADMIN";
  const close = (action: "WARN" | "BAN" | "REMOVE" | "DISMISS", done: string) =>
    run(async () => {
      await api(`/api/moderation/phone/${r.id}`, { json: { action, comment, ...(action === "BAN" && { days: days === "" ? null : Number(days) }), userId: who || null } });
      toast.success(done);
      router.refresh();
    });
  return (
    <Card>
      <div>
        <p className="text-sm font-semibold text-gold-ink">{KINDS[r.kind]}</p>
        <h2 className="text-2xl leading-tight [overflow-wrap:anywhere]">{s.what === "group" ? s.chat.name : s.what === "message" ? s.message.by.name : s.by.name}</h2>
        <p className="text-sm text-muted-foreground">
          Reported by <Player name={r.reporter} />, <TimeAgo date={r.at} />
          {r.reported && s.what !== "group" && (
            <>
              . It belongs to <Player name={r.reported.username} />
            </>
          )}
          .
        </p>
      </div>
      <blockquote className="border-l-3 border-gold pl-4 [overflow-wrap:anywhere] whitespace-pre-line">{r.reason}</blockquote>
      {s.what === "message" ? (
        <>
          <Said message={s.message} whole />
          <p className="text-sm text-muted-foreground">
            {s.chat.name}: {s.chat.people.map((p) => `@${p.handle}`).join(", ")}
          </p>
        </>
      ) : s.what === "group" ? (
        <>
          <p className="text-sm text-muted-foreground">In it: {s.chat.people.map((p) => `@${p.handle}`).join(", ")}</p>
          {s.chat.picture && <Pictures files={[s.chat.picture]} />}
          <div className="max-h-96 space-y-2 overflow-y-auto pr-1" tabIndex={0} role="region" aria-label="The last messages in the group">
            {s.messages.map((m) => (
              <Said key={m.id} message={m} />
            ))}
          </div>
        </>
      ) : s.what === "wallpaper" ? (
        <Pictures files={[s.image]} />
      ) : (
        <div className="rounded-md bg-background px-4 py-3 text-lg">
          <p className="[overflow-wrap:anywhere] whitespace-pre-line">{s.text}</p>
          {s.options.length > 0 && <p className="mt-1 text-base text-muted-foreground">Poll: {s.options.join(" / ")}</p>}
          <div className="mt-2 empty:hidden">
            <Pictures files={s.images} />
          </div>
          <Link href={s.href} className="inline-link text-base">
            Open it on Pulse
          </Link>
        </div>
      )}
      <p className="text-sm text-muted-foreground">This is a copy from the moment it was reported. Nothing they do now changes it.</p>
      {mine ? (
        <p className="rounded-md border border-input px-4 py-3">This one is about you, so another moderator has to deal with it.</p>
      ) : (
        <div className="space-y-3 border-t pt-4">
          {people.length > 0 && (
            <Field id={`who-${r.id}`} label="Who a warning or a ban is for">
              <select id={`who-${r.id}`} value={who} onChange={(e) => setWho(e.target.value)} className={selectClass}>
                <option value="">Choose somebody</option>
                {people.map((p) => (
                  <option key={p.userId} value={p.userId!}>
                    {p.player} (@{p.handle})
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field id={`say-${r.id}`} label="What you write to them" hint="Needed for everything but Dismiss. Whoever reported it is not named." error={fields.comment}>
            <Textarea id={`say-${r.id}`} value={comment} rows={2} maxLength={1000} className="min-h-16" onChange={(e) => setComment(e.target.value)} aria-describedby={`say-${r.id}-note`} />
          </Field>
          <FormError>{error}</FormError>
          <div className="flex flex-wrap items-center gap-2">
            <Button disabled={pending} onClick={() => void close("WARN", "They have been warned")}>
              Warn
            </Button>
            {REMOVE[r.kind] && (
              <Button variant="outline" disabled={pending} onClick={() => void close("REMOVE", "Done, and they have been told why")}>
                {REMOVE[r.kind]}
              </Button>
            )}
            <span className="flex items-center gap-1.5">
              <Button variant="destructive" disabled={pending} onClick={() => void close("BAN", "They are banned")}>
                Ban
              </Button>
              for
              <Input type="number" min={1} max={3650} value={days} onChange={(e) => setDays(e.target.value)} aria-label="Days. Leave it empty for good." placeholder="ever" className="num w-16 px-2.5" />
              days
            </span>
            <Button variant="ghost" disabled={pending} onClick={() => void close("DISMISS", "Dismissed")}>
              Dismiss
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}

function Waiting({ item: p }: { item: PulseItem }) {
  const router = useRouter();
  const { run, pending, error } = useRequest();
  return (
    <Card>
      <div className="flex items-center gap-3">
        <UserAvatar user={{ username: p.face.name, avatarUrl: p.face.avatar }} size={44} />
        <div className="min-w-0">
          <h2 className="flex items-center gap-1.5 text-xl leading-tight">
            <span className="truncate">{p.face.name}</span>
            <BoosterMark tier={p.booster} className="text-xs" />
          </h2>
          <p className="text-sm text-muted-foreground">
            @{p.face.handle}, played by <Player name={p.player} /> · <TimeAgo date={p.at} />
            {p.friends && " · for friends"}
          </p>
        </div>
      </div>
      {p.text && <p className="text-lg [overflow-wrap:anywhere] whitespace-pre-line">{p.text}</p>}
      {p.options.length > 0 && <p className="text-muted-foreground">Poll: {p.options.join(" / ")}</p>}
      <Pictures files={p.images} />
      {p.mine ? (
        <p className="rounded-md border border-input px-4 py-3">This one is yours, so another moderator has to review it.</p>
      ) : (
        <>
          <ReviewForm
            pending={pending}
            onReview={(action, comment) =>
              void run(async () => {
                await api("/api/moderation/phone", { json: { what: p.what, id: p.id, action, comment } });
                toast.success(action === "APPROVE" ? "It is on Pulse now" : "Turned down");
                router.refresh();
              })
            }
          />
          <FormError>{error}</FormError>
        </>
      )}
    </Card>
  );
}
