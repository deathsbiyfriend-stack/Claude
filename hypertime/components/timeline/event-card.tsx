"use client";
import { ArrowDown, ArrowUp, ArrowUpRight, Flag, GitBranch, Link2, Pencil, Route, Smartphone, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { PlaceLine } from "@/components/atlas/place-line";
import { UserAvatar } from "@/components/avatar";
import { Field, FormError } from "@/components/field";
import Link from "@/components/link";
import { PhoneLink } from "@/components/shell/phone-button";
import { Story } from "@/components/story";
import { TimeAgo } from "@/components/time-ago";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useViewer } from "@/components/viewer-context";
import { api, errorMessage, useRequest } from "@/lib/client";
import type { EventDetail } from "@/lib/timeline/read";
import { FIXED_POINT_WORDS, kindLabel, years, type StreamEra, type StreamEvent, type StreamFace, type StreamTeam } from "@/lib/timeline/stream";
import { cn } from "@/lib/utils";
import { Faces } from "./node";
import { Star } from "./star";

type Props = {
  /** What the line already knows, shown until the rest is here. Missing for one that only a moderator can open. */
  event: StreamEvent | null;
  id: string;
  /** Goes up when something changed, so that this reads it again. */
  turn: number;
  eras: StreamEra[];
  teams: StreamTeam[];
  faces: Record<string, StreamFace>;
  earlier: string | null;
  later: string | null;
  /** Branches are awake, and this reader can make one. */
  canBranch: boolean;
  onOpen: (id: string) => void;
  onClose: () => void;
  onFollow: (id: string) => void;
  onEdit: (event: EventDetail) => void;
  onChanged: () => void;
};

/** Everything about one event. In the middle of a large screen, and from the bottom on a phone. */
export function TimelineEventCard({ event, id, turn, eras, teams, faces, earlier, later, canBranch, onOpen, onClose, onFollow, onEdit, onChanged }: Props) {
  const viewer = useViewer();
  const [read, setRead] = useState<{ key: string; detail?: EventDetail; problem?: string } | null>(null);
  const [asking, setAsking] = useState<"delete" | "fix" | "unfix" | "report" | "branch" | null>(null);
  const key = `${id}:${turn}`;
  useEffect(() => {
    let here = true;
    api<EventDetail>(`/api/timeline/events/${id}`).then(
      (detail) => here && setRead({ key: `${id}:${turn}`, detail }),
      (e) => here && setRead({ key: `${id}:${turn}`, problem: errorMessage(e) }),
    );
    return () => {
      here = false;
    };
  }, [id, turn]);
  const detail = read?.key === key ? read.detail : undefined;
  const problem = read?.key === key ? read.problem : undefined;

  const type = detail?.type ?? event?.type ?? "EVENT";
  const fixed = type === "FIXED_POINT";
  const era = detail?.era ?? eras.find((e) => e.id === event?.eraId);
  const team = detail ? detail.team : (teams.find((t) => t.slug === event?.faction) ?? null);
  const people = detail?.characters ?? event?.characterIds.flatMap((c) => faces[c] ?? []) ?? [];
  const title = detail?.title ?? event?.title ?? (problem ? "This event is gone" : "Opening");
  const connected = Boolean(detail && (detail.causedBy || detail.ledTo.length > 0));

  const go = (to: string | null) => {
    if (!to) return;
    setAsking(null);
    onOpen(to);
  };
  const share = async () => {
    const url = `${window.location.origin}/timeline#event-${id}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("The link is copied");
    } catch {
      window.prompt("Copy this link", url);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        aria-describedby={undefined}
        data-testid="event-card"
        data-fixed={fixed}
        onCloseAutoFocus={(e) => {
          // Back to its dot on the line, which may not be the one this was opened from.
          e.preventDefault();
          document.getElementById(`event-${id}`)?.focus({ preventScroll: true });
        }}
        className="gap-0 p-0 data-[fixed=true]:[&>[data-slot=dialog-close]]:text-(--on-gold) max-sm:top-auto max-sm:bottom-0 max-sm:max-h-[88dvh] max-sm:max-w-full max-sm:translate-y-0 max-sm:rounded-b-none max-sm:data-closed:slide-out-to-bottom-full max-sm:data-open:slide-in-from-bottom-full sm:max-w-2xl"
        onKeyDown={(e) => {
          if (asking || (e.target as HTMLElement).closest("input, textarea")) return;
          if (e.key === "ArrowUp" && earlier) go(earlier);
          else if (e.key === "ArrowDown" && later) go(later);
          else return;
          e.preventDefault();
        }}
      >
        {fixed && (
          <p className="flex items-center gap-2.5 bg-gold py-2.5 pr-12 pl-5 font-extrabold text-(--on-gold) sm:pl-7" data-testid="fixed-banner">
            <Star className="size-6 shrink-0 [--background:var(--gold)]" />
            {FIXED_POINT_WORDS}
          </p>
        )}
        <div className="px-5 pt-5 pb-6 sm:px-7 sm:pt-6">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 pr-9 text-sm font-semibold text-muted-foreground">
            {era && (
              <span className="flex items-center gap-2 text-foreground">
                <span className="size-3 rounded-full" style={{ background: era.color }} aria-hidden />
                {era.name}
                <span className="num font-semibold text-muted-foreground">{years(era)}</span>
              </span>
            )}
            {(detail?.dateLabel ?? event?.dateLabel) && <span>{detail?.dateLabel ?? event?.dateLabel}</span>}
            <span className={cn("rounded-sm px-1.5 py-px font-bold", fixed ? "bg-gold text-(--on-gold)" : "bg-secondary text-secondary-foreground")}>{kindLabel(type)}</span>
          </p>
          <DialogTitle className="display mt-2.5 pr-6 text-4xl [overflow-wrap:anywhere] sm:text-5xl">{title}</DialogTitle>

          {detail && detail.status !== "APPROVED" && (
            <div className={cn("mt-4 rounded-md border px-4 py-3", detail.status === "DENIED" ? "border-crimson bg-crimson/12" : "border-dashed border-input")}>
              <p className="font-bold">{detail.status === "DENIED" ? "A moderator asked for changes" : "Under review"}</p>
              <p className="mt-0.5 whitespace-pre-line text-muted-foreground">{detail.status === "DENIED" ? (detail.modComment ?? "Change it and send it in again.") : "Only its writer and the moderators can see this until it is approved."}</p>
            </div>
          )}

          <div className="mt-4 min-h-16">
            {detail ? <Story>{detail.description}</Story> : problem ? <p className="text-lg text-muted-foreground">{problem}</p> : <p className="font-prose text-lg leading-relaxed text-muted-foreground">{event?.excerpt}</p>}
          </div>

          {(people.length > 0 || team || detail?.thread || detail?.comic || detail?.place) && (
            <dl className="mt-6 grid gap-x-8 gap-y-4 border-t pt-5 sm:grid-cols-2">
              {people.length > 0 && (
                <div className="sm:col-span-2">
                  <dt className="mb-2 text-sm text-muted-foreground">{people.length === 1 ? "Character" : "Characters"}</dt>
                  <dd className="flex flex-wrap gap-2">
                    {people.map((p) => (
                      <Link key={p.id} href={`/characters/${p.id}`} className="flex items-center gap-2.5 rounded-md bg-card py-1.5 pr-3.5 pl-1.5 font-bold outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60">
                        <Faces faces={[p]} size={28} />
                        {p.name}
                      </Link>
                    ))}
                  </dd>
                </div>
              )}
              {team && (
                <div>
                  <dt className="mb-1 text-sm text-muted-foreground">Faction</dt>
                  <dd>
                    <Link href={`/factions/${team.slug}`} className="inline-flex items-center gap-2 font-bold hover:underline">
                      <span className="size-3 rounded-[2px]" style={{ background: team.color }} aria-hidden />
                      {team.name}
                    </Link>
                  </dd>
                </div>
              )}
              {detail?.place && (
                <div>
                  <dt className="mb-1 text-sm text-muted-foreground">Where</dt>
                  <dd>
                    <PlaceLine place={detail.place} className="font-bold" />
                  </dd>
                </div>
              )}
              {detail?.comic && (
                <div>
                  <dt className="mb-1 text-sm text-muted-foreground">On the comic rack</dt>
                  <dd>
                    <Link href={detail.comic.href} className="inline-link font-bold">
                      {detail.comic.title}
                    </Link>
                  </dd>
                </div>
              )}
              {detail?.thread && (
                <div>
                  <dt className="mb-1 text-sm text-muted-foreground">Told in</dt>
                  <dd>
                    <Link href={`/threads/${detail.thread.id}`} className="inline-link font-bold">
                      {detail.thread.title}
                    </Link>
                  </dd>
                </div>
              )}
            </dl>
          )}

          {detail && connected && (
            <div className="mt-6 grid gap-3 border-t pt-5 sm:grid-cols-2">
              {detail.causedBy && (
                <section>
                  <h3 className="mb-1.5 text-base">Caused by →</h3>
                  <Step onClick={() => go(detail.causedBy!.id)}>{detail.causedBy.title}</Step>
                </section>
              )}
              {detail.ledTo.length > 0 && (
                <section>
                  <h3 className="mb-1.5 text-base">Led to →</h3>
                  <ul className="space-y-1.5">
                    {detail.ledTo.map((e) => (
                      <li key={e.id}>
                        <Step onClick={() => go(e.id)}>{e.title}</Step>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}

          {detail && (
            <>
              <p className="mt-6 flex items-center gap-2.5 text-muted-foreground">
                <UserAvatar user={detail.author} size={30} />
                <span>
                  Written by{" "}
                  <Link href={`/u/${detail.author.username}`} className="font-bold text-foreground hover:underline">
                    {detail.author.username}
                  </Link>
                  , <TimeAgo date={detail.createdAt} />
                </span>
              </p>
              {asking ? (
                <Ask
                  what={asking}
                  event={detail}
                  onDone={(result) => {
                    setAsking(null);
                    if (result === "gone") onClose();
                    if (result !== "nothing") onChanged();
                  }}
                />
              ) : (
                <div className="mt-5 flex flex-wrap gap-2">
                  {detail.thread && (
                    <Button asChild>
                      <Link href={`/threads/${detail.thread.id}`}>
                        Open Thread <ArrowUpRight />
                      </Link>
                    </Button>
                  )}
                  {connected && (
                    <Button variant="outline" onClick={() => onFollow(id)}>
                      <Route /> Follow this story
                    </Button>
                  )}
                  <Button variant="outline" onClick={() => void share()}>
                    <Link2 /> Copy link
                  </Button>
                  {viewer && detail.status === "APPROVED" && (
                    <Button asChild variant="outline">
                      <PhoneLink href={`/phone/pulse/compose?event=${id}`}>
                        <Smartphone /> Share on Pulse
                      </PhoneLink>
                    </Button>
                  )}
                  {detail.rights.edit && (
                    <Button variant="outline" onClick={() => onEdit(detail)}>
                      <Pencil /> {detail.status === "DENIED" ? "Make changes" : "Edit"}
                    </Button>
                  )}
                  {detail.rights.fix && (
                    <Button variant="outline" onClick={() => setAsking("fix")}>
                      <Star className="size-4" /> Make it a Fixed Point
                    </Button>
                  )}
                  {detail.rights.unfix && (
                    <Button variant="outline" onClick={() => setAsking("unfix")}>
                      Make it an ordinary event
                    </Button>
                  )}
                  {canBranch && type === "FLASHPOINT" && (
                    <Button variant="outline" onClick={() => setAsking("branch")}>
                      <GitBranch /> Start a branch here
                    </Button>
                  )}
                  {detail.rights.remove && (
                    <Button variant="ghost" onClick={() => setAsking("delete")}>
                      <Trash2 /> Delete
                    </Button>
                  )}
                  {detail.rights.report && (
                    <Button variant="ghost" onClick={() => setAsking("report")}>
                      <Flag /> Report
                    </Button>
                  )}
                </div>
              )}
            </>
          )}
        </div>
        {(earlier || later) && (
          <div className="sticky bottom-0 flex justify-between gap-2 border-t bg-popover px-3 py-2 sm:px-5">
            <Button variant="ghost" size="sm" disabled={!earlier} onClick={() => go(earlier)}>
              <ArrowUp /> Earlier
            </Button>
            <Button variant="ghost" size="sm" disabled={!later} onClick={() => go(later)}>
              Later <ArrowDown />
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

const Step = ({ onClick, children }: { onClick: () => void; children: string }) => (
  <button type="button" onClick={onClick} className="block w-full rounded-md bg-card px-3.5 py-2.5 text-left leading-snug font-bold [overflow-wrap:anywhere] outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60">
    {children}
  </button>
);

const ASK = {
  delete: { title: "Take it off the Time Stream?", text: "This cannot be undone. A thread it is linked to stays where it is.", yes: "Delete it", done: "The event is gone" },
  fix: { title: "Make this a Fixed Point?", text: "It gets a gold star, and Skeets tells everybody on Discord. After that only an admin can change it.", yes: "Make it a Fixed Point", done: "It is a Fixed Point now" },
  unfix: { title: "Make it an ordinary event again?", text: "It keeps its place and its words, and loses the star.", yes: "Yes, do that", done: "It is an ordinary event now" },
  report: { title: "What is wrong with it?", text: "Every moderator gets a message with what you write. The writer does not see who reported it.", yes: "Send the report", done: "The moderators know. Thank you" },
  branch: { title: "Start a branch here", text: "A second course of history that leaves the main one at this Flashpoint.", yes: "Start the branch", done: "The branch is open" },
} as const;

/** The second look before something that matters, in place of the buttons. */
function Ask({ what, event, onDone }: { what: keyof typeof ASK; event: EventDetail; onDone: (result: "gone" | "changed" | "nothing") => void }) {
  const { run, pending, error, fields } = useRequest();
  const [words, setWords] = useState("");
  const [name, setName] = useState("");
  const { title, text, yes, done } = ASK[what];
  const url = `/api/timeline/events/${event.id}`;
  const send = () =>
    run(async () => {
      if (what === "delete") await api(url, { method: "DELETE" });
      else if (what === "fix") await api(`${url}/fixed-point`, { json: {} });
      else if (what === "unfix") await api(url, { method: "PATCH", json: { unfix: true } });
      else if (what === "report") await api(`${url}/report`, { json: { reason: words } });
      else await api("/api/timeline/branches", { json: { name, description: words, splitEventId: event.id } });
      toast.success(done);
      onDone(what === "delete" ? "gone" : what === "report" ? "nothing" : "changed");
    });
  return (
    <form
      className="mt-5 space-y-3 rounded-md border border-input p-4"
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <p className="text-lg font-extrabold [font-stretch:84%]">{title}</p>
      <p className="text-muted-foreground">{text}</p>
      {what === "branch" && (
        <Field id="branch-name" label="Name" error={fields.name}>
          <Input id="branch-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required />
        </Field>
      )}
      {(what === "report" || what === "branch") && <Textarea aria-label={what === "report" ? "What is wrong" : "What is different there"} value={words} onChange={(e) => setWords(e.target.value)} rows={3} maxLength={what === "report" ? 500 : 2000} required autoFocus={what === "report"} />}
      <FormError>{error}</FormError>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant={what === "delete" ? "destructive" : "default"} disabled={pending}>
          {yes}
        </Button>
        <Button type="button" variant="ghost" onClick={() => onDone("nothing")}>
          Never mind
        </Button>
      </div>
    </form>
  );
}
