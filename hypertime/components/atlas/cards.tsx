"use client";
import { ArrowLeft, ArrowRight, Clock, EyeOff, Lock, Megaphone, Pencil, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import Link from "@/components/link";
import { TimeAgo } from "@/components/time-ago";
import { Button } from "@/components/ui/button";
import type { Happening } from "@/lib/atlas/happening";
import { PIN_ICONS, type PinIcon as PinKey } from "@/lib/atlas/icons";
import type { Person } from "@/lib/atlas/people";
import { agoInDays, HAPPENINGS, isStale, whereLine } from "@/lib/atlas/rules";
import type { PersonCard, PlacePage } from "@/lib/atlas/view";
import { api, useRequest } from "@/lib/client";
import { cn } from "@/lib/utils";
import { countTeams, heldBy, teamOf, useDesk, whereOf } from "./desk";
import { Face } from "./face";
import { colorOf } from "./layout";
import { MoveHere } from "./move-here";
import { PinIcon } from "./pin-icon";
import { SIGNS } from "./signs";
import type { Moved } from "./whereabouts";

/** One thing looked at closely, in place of the lists. Its heading takes the focus, so that a screen reader starts there. */
export function Card({ title, mark, sub, children, label = "Back to the map", onBack }: { title: string; mark?: ReactNode; sub?: ReactNode; children: ReactNode; label?: string; onBack?: () => void }) {
  const desk = useDesk();
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => head.current?.focus({ preventScroll: true }), []);
  return (
    <div
      className="space-y-4"
      data-testid="atlas-card"
      onKeyDown={(e) => {
        // Not while somebody writes in it: a slip of the finger would lose their words.
        if (e.key !== "Escape" || e.defaultPrevented || (e.target as Element).closest("input, textarea, select, [role=dialog], [role=listbox]")) return;
        if (onBack) onBack();
        else desk.show(null);
      }}
    >
      <button type="button" onClick={onBack ?? (() => desk.show(null))} className="mb-2.5 flex items-center gap-1.5 rounded-sm text-sm font-semibold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
        <ArrowLeft className="size-4" aria-hidden />
        {label}
      </button>
      <div className="flex items-start gap-3">
        {mark}
        <div className="min-w-0 flex-1">
          <h2 ref={head} tabIndex={-1} className="font-heading text-xl leading-tight font-extrabold [font-stretch:84%] text-balance outline-none">
            {title}
          </h2>
          {sub && <div className="mt-0.5 text-sm text-muted-foreground">{sub}</div>}
        </div>
      </div>
      {children}
    </div>
  );
}
const Head = ({ children }: { children: ReactNode }) => <h3 className="mb-1.5 text-sm font-bold text-muted-foreground">{children}</h3>;

const rowClass = "flex w-full items-center gap-3 rounded-sm px-2 py-1.5 text-left outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50";
export function PersonRow({ person, note }: { person: Person; note?: string }) {
  const desk = useDesk();
  return (
    <button type="button" className={rowClass} onClick={() => desk.show({ kind: "person", id: person.id }, true)}>
      <Face name={person.name} src={person.face} size={36} ring={teamOf(desk, person.team).color} stale={person.stale} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{person.name}</span>
        <span className="block truncate text-sm text-muted-foreground">{note ?? whereLine(whereOf(person))}</span>
      </span>
    </button>
  );
}
export function HappeningRow({ what, place }: { what: Happening; place?: string }) {
  const desk = useDesk();
  const Icon = SIGNS[what.kind];
  return (
    <button type="button" className={cn(rowClass, "items-start")} onClick={() => desk.show({ kind: "happening", id: what.id }, true)}>
      <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full text-[#0b1220]" style={{ background: colorOf(what) }}>
        <Icon className="size-4" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block leading-snug font-semibold text-balance">{what.title}</span>
        <span className="block truncate text-sm text-muted-foreground">
          {HAPPENINGS[what.kind].name}
          {place && ` in ${place}`}
          {desk.year === null && (
            <>
              , <TimeAgo date={what.when} />
            </>
          )}
        </span>
      </span>
    </button>
  );
}
const TeamName = ({ slug }: { slug: string | null }) => {
  const team = teamOf(useDesk(), slug);
  const dot = <span className="size-2.5 rounded-full border border-foreground/40" style={{ background: team.color }} aria-hidden />;
  return slug ? (
    <Link href={`/factions/${team.slug}`} className="inline-flex items-center gap-1.5 hover:underline">
      {dot}
      {team.name}
    </Link>
  ) : (
    <span className="inline-flex items-center gap-1.5">
      {dot}
      {team.name}
    </span>
  );
};

/** Asks for one thing each time its address changes. */
function useAsked<T>(path: string | null) {
  const [answer, setAnswer] = useState<{ path: string; value: T | null } | null>(null);
  useEffect(() => {
    if (!path) return;
    const stop = new AbortController();
    api<T>(path, { signal: stop.signal }).then((value) => setAnswer({ path, value }), () => !stop.signal.aborted && setAnswer({ path, value: null }));
    return () => stop.abort();
  }, [path]);
  return answer?.path === path ? answer : null;
}

export function PersonDetails({ id }: { id: string }) {
  const desk = useDesk();
  const person = desk.people.find((p) => p.id === id);
  // Asked again when they have moved in the meantime.
  const asked = useAsked<PersonCard>(`/api/characters/${id}/presence${person ? `?since=${Date.parse(person.since)}` : ""}`);
  const card = asked?.value;
  const mine = desk.mine.find((m) => m.id === id);
  const name = person?.name ?? card?.name ?? mine?.name;
  if (!name)
    return (
      <Card title={asked ? "Nobody by that name is here" : "Looking for them…"}>
        <p className="text-muted-foreground">{asked && "They may have left the story."}</p>
      </Card>
    );
  const past = desk.year !== null;
  const where = past && person ? whereOf(person) : (card?.where ?? (person ? whereOf(person) : mine!.where));
  const may = desk.viewerId && (desk.staff || (card?.userId ?? person?.userId) === desk.viewerId || !!mine);
  const stale = isStale(where.mode, where.movedAt);
  return (
    <Card
      title={name}
      mark={<Face name={name} src={person?.face ?? card?.face ?? mine?.portraitUrl ?? null} size={72} ring={teamOf(desk, card?.team?.slug ?? person?.team).color} stale={stale} />}
      sub={
        <>
          {card?.realName && <p>{card.realName}</p>}
          <p>
            <TeamName slug={card?.team?.slug ?? person?.team ?? null} />
          </p>
        </>
      }
    >
      <div className="rounded-md border bg-well px-3 py-2.5">
        <p className="font-semibold">{past && person ? `In ${person.place} that year` : whereLine(where)}</p>
        {!past && where.mode !== "UNKNOWN" && (
          <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
            <Clock className="size-3.5" aria-hidden />
            {where.mode === "IN_TRANSIT" ? "Left" : stale ? "No signal since" : "There since"} {agoInDays(where.movedAt)}
          </p>
        )}
        {!past && where.mode === "UNKNOWN" && <p className="mt-0.5 text-sm text-muted-foreground">No signal at all.</p>}
      </div>
      {!past && card && (
        <>
          {card.home && where.mode !== "HOME" && (
            <p className="text-sm">
              <span className="text-muted-foreground">Home: </span>
              {card.home}
            </p>
          )}
          {card.pulse && (
            <Link href={`/phone/pulse/${card.pulse.id}`} className="block rounded-md border px-3 py-2.5 hover:bg-accent">
              <span className="text-sm text-muted-foreground">
                @{card.pulse.handle}, <TimeAgo date={card.pulse.when} />
              </span>
              <span className="mt-0.5 block break-words">{card.pulse.text || "A picture"}</span>
            </Link>
          )}
          {card.scenes.length > 0 && (
            <div>
              <Head>Writing in</Head>
              <ul className="space-y-1">
                {card.scenes.map((s) => (
                  <li key={s.id}>
                    <Link href={`/threads/${s.id}`} className="inline-link font-semibold">
                      {s.title}
                    </Link>
                    {s.place && <span className="text-sm text-muted-foreground"> in {s.place}</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
      <div className="flex flex-wrap gap-2">
        <Button asChild size="sm" variant={may && !past ? "outline" : "default"}>
          <Link href={`/characters/${id}`}>View character</Link>
        </Button>
        {may && !past && card && (
          <Button size="sm" onClick={() => desk.move({ id, name, portraitUrl: card.face, where: card.where, presence: card.presence as Moved | null })}>
            Move
          </Button>
        )}
      </div>
    </Card>
  );
}

function MoveHereNow(props: { regionId: string; pinId?: string; name: string }) {
  const desk = useDesk();
  return desk.year === null ? <MoveHere {...props} mine={desk.mine} onMoved={() => desk.refresh("people")} /> : null;
}

const FEW = 6;
export function PlaceDetails({ id }: { id: string }) {
  const desk = useDesk();
  const [all, setAll] = useState(false);
  const place = desk.place.get(id);
  const asked = useAsked<PlacePage>(place && desk.year === null ? `/api/maps/regions/${id}` : null);
  if (!place) return <Card title="That place is not on the map any more">{null}</Card>;
  const people = desk.people.filter((p) => p.at === id && (p.mode !== "IN_TRANSIT" || p.to === id));
  const coming = desk.people.filter((p) => p.mode === "IN_TRANSIT" && p.to === id && p.at !== id);
  const happening = desk.happening.filter((h) => h.at === id);
  const pulse = asked?.value?.pulse ?? [];
  const teams = countTeams(people, id);
  const zone = place.kind === "ZONE";
  return (
    <Card
      title={place.name}
      mark={<span className="mt-1.5 size-4 shrink-0 rounded-full border border-foreground/40" style={{ background: place.color }} aria-hidden />}
      sub={
        <span className="flex flex-wrap items-center gap-x-3">
          {desk.world.name}
          {place.hidden && (
            <span className="inline-flex items-center gap-1">
              <EyeOff className="size-3.5" aria-hidden /> Hidden
            </span>
          )}
        </span>
      }
    >
      {place.about && <p>{place.about}</p>}
      {!zone && (
        <div>
          <p className="flex items-center gap-1.5 font-semibold">
            {heldBy(desk, desk.control[id], id)}
            {place.locked && desk.staff && desk.year === null && <Lock className="size-3.5 text-muted-foreground" aria-label="Settled by a moderator" />}
          </p>
          {teams.length > 0 && (
            <div className="mt-1.5 flex h-2 overflow-hidden rounded-full" aria-hidden>
              {teams.map(([slug, n]) => (
                <span key={slug} style={{ flexGrow: n, background: teamOf(desk, slug).color }} className="border-r border-popover last:border-0" />
              ))}
            </div>
          )}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {place.opens && desk.year === null && (
          <Button size="sm" onClick={() => desk.enter(place.opens!.key, id)}>
            Enter {place.opens.name}
            <ArrowRight aria-hidden />
          </Button>
        )}
        {!zone && (
          <Button asChild size="sm" variant={place.opens ? "outline" : "default"}>
            <Link href={`/maps/${desk.world.key}/${place.slug}`}>Everything here</Link>
          </Button>
        )}
      </div>
      {people.length > 0 && (
        <div>
          <Head>{people.length === 1 ? "One person here" : `${people.length} people here`}</Head>
          <ul className="-mx-2">
            {(all ? people : people.slice(0, FEW)).map((p) => (
              <li key={p.id}>
                <PersonRow person={p} />
              </li>
            ))}
          </ul>
          {people.length > FEW && !all && (
            <button type="button" className="inline-link mt-1 text-sm font-semibold" onClick={() => setAll(true)}>
              Show all {people.length}
            </button>
          )}
        </div>
      )}
      {coming.length > 0 && (
        <div>
          <Head>On their way here</Head>
          <ul className="-mx-2">
            {coming.slice(0, FEW).map((p) => (
              <li key={p.id}>
                <PersonRow person={p} />
              </li>
            ))}
          </ul>
        </div>
      )}
      {happening.length > 0 && (
        <div>
          <Head>{desk.year === null ? "Happening now" : "What happened"}</Head>
          <ul className="-mx-2">
            {happening.slice(0, 8).map((h) => (
              <li key={h.id}>
                <HappeningRow what={h} />
              </li>
            ))}
          </ul>
        </div>
      )}
      {pulse.length > 0 && (
        <div>
          <Head>Posted from here</Head>
          <ul className="space-y-2">
            {pulse.slice(0, 3).map((p) => (
              <li key={p.id}>
                <Link href={`/phone/pulse/${p.id}`} className="block rounded-md border px-3 py-2 hover:bg-accent">
                  <span className="text-sm text-muted-foreground">
                    @{p.by.handle}, <TimeAgo date={p.when} />
                  </span>
                  <span className="block break-words">{p.text || "A picture"}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      {!zone && <MoveHereNow regionId={id} name={place.name} />}
      {desk.staff && desk.year === null && (
        <div className="flex flex-wrap gap-2 border-t pt-3">
          <Button size="sm" variant="outline" onClick={() => desk.show({ kind: "place-form", id })}>
            <Pencil aria-hidden /> Edit
          </Button>
          {!zone && (
            <Button size="sm" variant="outline" onClick={() => desk.show({ kind: "notice-form", placeId: id })}>
              <Megaphone aria-hidden /> Put up a notice
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}

export function CrowdDetails({ people, title }: { people: string[]; title: string }) {
  const desk = useDesk();
  const here = people.flatMap((id) => desk.people.find((p) => p.id === id) ?? []);
  return (
    <Card title={title} sub={`${here.length} people`}>
      <ul className="-mx-2">
        {here.map((p) => (
          <li key={p.id}>
            <PersonRow person={p} />
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function PinDetails({ id }: { id: string }) {
  const desk = useDesk();
  const { run, pending, error } = useRequest();
  const [sure, setSure] = useState(false);
  const pin = desk.pin.get(id);
  if (!pin) return <Card title="That address is not on the map any more">{null}</Card>;
  const place = pin.placeId ? desk.place.get(pin.placeId) : undefined;
  const may = desk.staff || (pin.owner?.id === desk.viewerId && !pin.canon);
  const remove = async () => {
    if (!(await run(() => api(`/api/maps/pins/${id}`, { method: "DELETE" })))) return;
    toast.success(`${pin.name} is off the map.`);
    desk.show(null);
    await desk.refresh("places");
  };
  return (
    <Card
      title={pin.name}
      mark={
        <span className="grid size-11 shrink-0 place-items-center rounded-md text-[#0b1220]" style={{ background: pin.color ?? "#ffc629" }}>
          <PinIcon icon={pin.icon} className="size-6" />
        </span>
      }
      sub={[PIN_ICONS[pin.icon as PinKey], place ? `${place.name}, ${desk.world.name}` : desk.world.name].filter(Boolean).join(", ")}
    >
      {pin.status === "PENDING" && <p className="rounded-md border border-gold bg-gold/12 px-3 py-2 text-sm">A moderator is going to look at this. Only you can see it until then.</p>}
      {pin.status === "DENIED" && <p className="rounded-md border border-crimson bg-crimson/12 px-3 py-2 text-sm">This was not put on the map{pin.comment ? `: ${pin.comment}` : "."} You can change it and send it again.</p>}
      {pin.about && <p className="break-words">{pin.about}</p>}
      {pin.owner && !pin.canon && (
        <p className="text-sm text-muted-foreground">
          Added by{" "}
          <Link href={`/u/${pin.owner.username}`} className="inline-link">
            {pin.owner.username}
          </Link>
        </p>
      )}
      {place && pin.status === "APPROVED" && <MoveHereNow regionId={place.id} pinId={pin.id} name={pin.name} />}
      {may && (
        <div className="flex flex-wrap gap-2 border-t pt-3">
          <Button size="sm" variant="outline" onClick={() => desk.show({ kind: "pin-form", id })}>
            <Pencil aria-hidden /> Edit
          </Button>
          <Button size="sm" variant={sure ? "destructive" : "outline"} disabled={pending} onClick={() => (sure ? void remove() : setSure(true))} onBlur={() => setSure(false)}>
            <Trash2 aria-hidden /> {sure ? "Press again to remove it" : "Remove"}
          </Button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm font-semibold text-destructive">
          {error}
        </p>
      )}
    </Card>
  );
}

export function HappeningDetails({ id }: { id: string }) {
  const desk = useDesk();
  const { run, pending } = useRequest();
  const what = desk.happening.find((h) => h.id === id);
  if (!what) return <Card title="That is over">{null}</Card>;
  const Icon = SIGNS[what.kind];
  const place = what.at ? desk.place.get(what.at) : undefined;
  const end = async () => {
    if (!(await run(() => api(`/api/maps/incidents/${id}`, { method: "DELETE" })))) return;
    toast.success("The notice is down.");
    desk.show(null);
    await desk.refresh("happening");
  };
  const open = { THREAD: "Open the scene", BOSS: "Open the fight", EVENT: "See it in the Time Stream", CRISIS: "Read more", CUSTOM: "Open the thread" }[what.kind];
  return (
    <Card
      title={what.title}
      mark={
        <span className="grid size-11 shrink-0 place-items-center rounded-full text-[#0b1220]" style={{ background: colorOf(what) }}>
          <Icon className="size-5.5" aria-hidden />
        </span>
      }
      sub={
        <>
          {HAPPENINGS[what.kind].name}
          {desk.year === null && (
            <>
              , <TimeAgo date={what.when} />
            </>
          )}
        </>
      }
    >
      {what.about && <p className="break-words">{what.about}</p>}
      {place && (
        <p className="text-sm">
          <span className="text-muted-foreground">Where: </span>
          <button type="button" className="inline-link font-semibold" onClick={() => desk.show({ kind: "place", id: place.id })}>
            {place.name}
          </button>
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {what.href && (
          <Button asChild size="sm">
            <Link href={what.href}>{open}</Link>
          </Button>
        )}
        {what.byHand && desk.staff && (
          <Button size="sm" variant="outline" disabled={pending} onClick={() => void end()}>
            Take it down
          </Button>
        )}
      </div>
    </Card>
  );
}
