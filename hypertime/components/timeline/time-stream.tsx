"use client";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useViewer } from "@/components/viewer-context";
import { api, errorMessage } from "@/lib/client";
import { isMod } from "@/lib/roles";
import type { Zoom } from "@/lib/timeline/layout";
import { courseOf, KINDS, matches, storyOf, type Filter, type Stream } from "@/lib/timeline/stream";
import { BranchBanner } from "./branch-banner";
import { TimelineEventCard } from "./event-card";
import { EventForm, type FormStart } from "./event-form";
import type { LiveThread } from "./node";
import { TimelineSpine, type SpineHandle } from "./spine";
import { Star } from "./star";
import { Source } from "./strands";
import { StreamTools } from "./tools";

/** The bar at the top of every page. */
const HEADER = 64;

/** What the address of the page says to show. */
type Show = Filter & { q: string; zoom: Zoom; branch: string | null; story: string | null };
const PLAIN: Show = { era: null, faction: null, character: null, types: [], q: "", zoom: "detail", branch: null, story: null };

function readAddress(stream: Stream): Show {
  const at = new URLSearchParams(window.location.search);
  const era = at.get("era");
  return {
    era: stream.eras.find((e) => String(e.order) === era || e.id === era)?.id ?? null,
    faction: stream.teams.find((t) => t.slug === at.get("faction"))?.slug ?? null,
    character: stream.faces[at.get("character") ?? ""]?.id ?? null,
    types: (at.get("type") ?? "").split(",").filter((k) => KINDS.some((x) => x.value === k)),
    q: (at.get("q") ?? "").slice(0, 80),
    zoom: at.get("zoom") === "overview" ? "overview" : "detail",
    branch: stream.branches?.find((b) => b.id === at.get("branch"))?.id ?? null,
    story: stream.events.find((e) => e.id === at.get("story"))?.id ?? null,
  };
}
function writeAddress(stream: Stream, show: Show, hash: string) {
  const at = new URLSearchParams();
  if (show.era) at.set("era", String(stream.eras.find((e) => e.id === show.era)!.order));
  if (show.faction) at.set("faction", show.faction);
  if (show.character) at.set("character", show.character);
  if (show.types.length) at.set("type", show.types.join(","));
  if (show.q.trim()) at.set("q", show.q.trim());
  if (show.zoom === "overview") at.set("zoom", "overview");
  if (show.branch) at.set("branch", show.branch);
  if (show.story) at.set("story", show.story);
  const next = `${window.location.pathname}${at.size ? `?${at}` : ""}${hash}`;
  if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`) window.history.replaceState(null, "", next);
}
const linked = () => window.location.hash.match(/^#event-([0-9a-f-]{36})$/)?.[1] ?? null;

export function TimeStream({ stream, threads }: { stream: Stream; threads: LiveThread[] }) {
  const viewer = useViewer();
  const router = useRouter();
  const staff = isMod(viewer);
  const spine = useRef<SpineHandle>(null);
  const tools = useRef<HTMLDivElement>(null);
  const [show, setShow] = useState<Show>(PLAIN);
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [turn, setTurn] = useState(0);
  const [form, setForm] = useState<FormStart | null>(null);
  const [found, setFound] = useState<string | null>(null);
  const [here, setHere] = useState(1);
  /** What the search found, for the words it was asked for. */
  const [search, setSearch] = useState<{ q: string; ids: Set<string> } | null>(null);
  /** Where to go once the page shows it. */
  const [heading, setHeading] = useState<{ id: string; jump?: boolean } | null>(null);
  const q = show.q.trim();

  const course = useMemo(() => courseOf(stream, show.branch), [stream, show.branch]);
  const looking = q && search?.q === q ? search.ids : null;
  const events = useMemo(() => course.filter((e) => matches(e, show) && (!looking || looking.has(e.id))), [course, show, looking]);
  const eras = useMemo(() => stream.eras.filter((e) => !show.era || e.id === show.era), [stream.eras, show.era]);
  const filtered = Boolean(show.era || show.faction || show.character || show.types.length || looking);
  const story = useMemo(() => (show.story ? storyOf(course, show.story) : null), [course, show.story]);
  const kinds = useMemo(() => KINDS.map((k) => k.value).filter((k) => k !== "RUN_EVENT" || stream.events.some((e) => e.type === k)), [stream.events]);
  const people = useMemo(() => Object.values(stream.faces).sort((a, b) => a.name.localeCompare(b.name)), [stream.faces]);
  const fixedPoints = stream.events.filter((e) => e.type === "FIXED_POINT" && !e.branchId).length;
  const written = stream.events.filter((e) => e.status === "APPROVED" && !e.branchId).length;

  // The address of the page says what to show, and only the browser knows it in full.
  const read = useEffectEvent(() => {
    const next = readAddress(stream);
    const to = linked();
    const target = to ? stream.events.find((e) => e.id === to) : null;
    if (target) {
      // A link to an event always finds it, whatever is being left out.
      if (!matches(target, next) || next.q) Object.assign(next, { era: null, faction: null, character: null, types: [], q: "" });
      next.branch = target.branchId;
      setFound(target.id);
      setHeading({ id: target.id, jump: true });
    } else if (to) setOpen(to); // perhaps one that only a moderator can open
    const place = window.location.hash.match(/^#(?:era-(\d)|(now))$/);
    // Two frames, so that the page has its height and the toolbar its place.
    if (place) requestAnimationFrame(() => requestAnimationFrame(() => (place[2] ? spine.current?.toNow() : spine.current?.toEra(Number(place[1])))));
    setShow(next);
    setReady(true);
  });
  // Only when somebody arrives, or follows a link on this page.
  useEffect(() => {
    const again = () => read();
    again();
    window.addEventListener("hashchange", again);
    return () => window.removeEventListener("hashchange", again);
  }, []);
  useEffect(() => {
    if (ready) writeAddress(stream, show, open ? `#event-${open}` : window.location.hash);
  }, [ready, stream, show, open]);

  // Somebody came to add one, perhaps from a thread.
  useEffect(() => {
    const at = new URLSearchParams(window.location.search);
    if (!at.has("add")) return;
    const thread = at.get("thread");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (viewer) setForm({ event: null, thread: thread && /^[0-9a-f-]{36}$/.test(thread) ? thread : undefined });
    else router.replace(`/login?next=${encodeURIComponent(`/timeline?${at}`)}`);
  }, [viewer, router]);

  useEffect(() => {
    if (!q) return;
    let current = true;
    const wait = setTimeout(async () => {
      try {
        const res = await api<{ eras: { events: { id: string }[] }[] }>(`/api/timeline?q=${encodeURIComponent(q)}`);
        if (current) setSearch({ q, ids: new Set(res.eras.flatMap((e) => e.events.map((x) => x.id))) });
      } catch (e) {
        if (current) toast.error(errorMessage(e));
      }
    }, 250);
    return () => {
      current = false;
      clearTimeout(wait);
    };
  }, [q, stream]);

  useEffect(() => {
    if (!heading || !events.some((e) => e.id === heading.id)) return;
    // Two frames, so that the page has its new height first.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        spine.current?.reveal(heading.id, { focus: true, jump: heading.jump });
        setHeading(null);
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [heading, events]);

  const covered = useCallback(() => HEADER + (tools.current?.offsetHeight ?? 0), []);
  const onWhere = useCallback(
    (order: number, far: number) => {
      tools.current?.style.setProperty("--far", String(order - 1 + far));
      setHere(order);
    },
    [],
  );
  const onOpen = useCallback((id: string) => {
    setFound(id);
    setOpen(id);
  }, []);
  const add = useCallback(
    (era?: { id: string }) => {
      if (viewer) setForm({ event: null, era: era?.id });
      else router.push(`/login?next=${encodeURIComponent("/timeline?add=1")}`);
    },
    [viewer, router],
  );
  const change = (next: Partial<Show>) => setShow((was) => ({ ...was, ...next }));

  const at = open ? events.findIndex((e) => e.id === open) : -1;
  const branches = stream.branches;
  const branch = branches?.find((b) => b.id === show.branch);

  return (
    <div className="pb-16">
      <div className="relative isolate overflow-clip bg-well">
        <Source to={50} className="absolute inset-y-0 left-9 -z-10 h-full w-[230vw] -translate-x-1/2 text-[#a9b8d4] opacity-55 sm:left-11 md:left-1/2 md:w-full dark:opacity-45" />
        <div className="page pt-12 pb-28 sm:pt-16 md:pb-36 md:text-center">
          <h1 className="display text-6xl sm:text-7xl lg:text-8xl">The Time Stream</h1>
          <p className="mt-4 max-w-xl text-lg leading-relaxed text-muted-foreground [text-shadow:0_0_14px_var(--well),0_0_6px_var(--well)] md:mx-auto">
            One shared history, from the first scattered names to the present day. The past is fog until somebody here writes it.
          </p>
          <div className="mt-6 flex flex-wrap gap-2 md:justify-center">
            <Button variant="gold" size="lg" onClick={() => add()}>
              <Plus /> Add Event
            </Button>
            {staff && (
              <Button variant="outline" size="lg" className="bg-well" onClick={() => setForm({ event: null, fixed: true })}>
                <Star className="size-5 text-gold-ink" /> Add a Fixed Point
              </Button>
            )}
            <Button variant="outline" size="lg" className="bg-well" onClick={() => spine.current?.toNow()}>
              Jump to Now
            </Button>
          </div>
          <p className="mt-5 flex items-center gap-2 text-sm font-semibold text-muted-foreground md:justify-center">
            <span className="rounded-sm bg-well px-1.5">{written === 0 ? "No events yet" : `${written} ${written === 1 ? "event" : "events"} so far`}</span>
            {fixedPoints > 0 && (
              <span className="flex items-center gap-1.5 rounded-sm bg-well px-1.5">
                <Star className="size-4 text-gold-ink" />
                {fixedPoints} {fixedPoints === 1 ? "Fixed Point" : "Fixed Points"}
              </span>
            )}
          </p>
        </div>
      </div>

      <StreamTools
        ref={tools}
        eras={stream.eras}
        here={here}
        teams={stream.teams}
        people={people}
        kinds={kinds}
        filter={show}
        onFilter={change}
        q={show.q}
        onSearch={(words) => change({ q: words })}
        zoom={show.zoom}
        onZoom={(zoom) => change({ zoom })}
        onEra={(order) => {
          if (show.era && stream.eras.find((e) => e.id === show.era)?.order !== order) {
            change({ era: null });
            setTimeout(() => spine.current?.toEra(order), 60);
          } else spine.current?.toEra(order);
        }}
        onNow={() => spine.current?.toNow()}
        onAdd={() => add()}
        branches={branches}
        branch={show.branch}
        onBranch={(branch) => change({ branch, story: null })}
        following={show.story ? (stream.events.find((e) => e.id === show.story)?.title ?? null) : null}
        onUnfollow={() => change({ story: null })}
      />

      <div className="page pt-8">
        {branch && (
          <BranchBanner
            branch={branch}
            from={stream.events.find((e) => e.id === branch.splitEventId)?.title ?? null}
            mayArchive={viewer?.role === "ADMIN"}
            onLeave={() => change({ branch: null, story: null })}
            onChanged={() => router.refresh()}
          />
        )}
        {filtered && events.length === 0 && (
          <p className="mb-8 rounded-md border-2 border-dashed border-input px-5 py-6 text-lg text-muted-foreground" role="status">
            Nothing on the Time Stream matches that.
          </p>
        )}
        <TimelineSpine ref={spine} eras={eras} events={events} faces={stream.faces} teams={stream.teams} zoom={show.zoom} filtered={filtered} story={story} found={found} threads={threads} covered={covered} onOpen={onOpen} onAdd={add} onWhere={onWhere} />
      </div>

      {open && (
        <TimelineEventCard
          key="card"
          id={open}
          turn={turn}
          event={stream.events.find((e) => e.id === open) ?? null}
          eras={stream.eras}
          teams={stream.teams}
          faces={stream.faces}
          earlier={at > 0 ? events[at - 1].id : null}
          later={at >= 0 ? (events[at + 1]?.id ?? null) : null}
          canBranch={Boolean(branches) && viewer?.role === "ADMIN"}
          onOpen={(id) => {
            onOpen(id);
            if (!events.some((e) => e.id === id)) change({ era: null, faction: null, character: null, types: [], q: "" });
            setHeading({ id });
          }}
          onClose={() => {
            window.history.replaceState(null, "", window.location.pathname + window.location.search);
            setOpen(null);
          }}
          onFollow={(id) => {
            change({ story: id });
            setOpen(null);
          }}
          onEdit={(event) => {
            setOpen(null);
            setForm({ event });
          }}
          onChanged={() => {
            setTurn((n) => n + 1);
            router.refresh();
          }}
        />
      )}
      {form && viewer && (
        <EventForm
          key={form.event?.id ?? "new"}
          stream={stream}
          start={form}
          branch={form.event ? (stream.events.find((e) => e.id === form.event!.id)?.branchId ?? null) : show.branch}
          awake={branches !== null}
          onClose={() => setForm(null)}
          onSaved={(id) => {
            setForm(null);
            change({ era: null, faction: null, character: null, types: [], q: "", story: null });
            setFound(id);
            setHeading({ id });
            setTurn((n) => n + 1);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
