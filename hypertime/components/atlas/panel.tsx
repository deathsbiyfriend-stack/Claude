"use client";
import { ChevronDown, ChevronRight, ChevronUp, PanelLeftClose, PanelLeftOpen, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react";
import Link from "@/components/link";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { whereLine } from "@/lib/atlas/rules";
import type { Found } from "@/lib/atlas/view";
import { api } from "@/lib/client";
import { cn } from "@/lib/utils";
import { HappeningRow, PersonRow } from "./cards";
import { heldBy, teamOf, useDesk, type Desk } from "./desk";
import { Face } from "./face";
import { PinIcon } from "./pin-icon";

const MORE = 40;
const plural = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`);

type Props = { open: boolean; onOpen: (open: boolean) => void; wide: boolean; children?: ReactNode };

/** Next to the map on a large screen, and a sheet under it on a phone. `children` is a card that is open instead of the lists. */
export function Panel({ open, onOpen, wide, children }: Props) {
  const desk = useDesk();
  const [q, setQ] = useState("");
  const body = useRef<HTMLDivElement>(null);
  const pull = useRef<number | null>(null);
  const card = !!children;
  useEffect(() => {
    if (card) body.current?.scrollTo({ top: 0 });
  }, [card]);

  // On a phone the top of the sheet can be pulled.
  const grab = {
    onPointerDown: (e: PointerEvent) => void (pull.current = e.clientY),
    onPointerUp: (e: PointerEvent) => {
      const far = pull.current === null ? 0 : e.clientY - pull.current;
      pull.current = null;
      if (Math.abs(far) > 24) onOpen(far < 0);
    },
  };
  if (wide && !open)
    return (
      <div className="atlas-closed" data-off-map>
        <Button variant="outline" size="icon" className="atlas-tool" aria-label="Show the list" title="Show the list" onClick={() => onOpen(true)}>
          <PanelLeftOpen aria-hidden />
        </Button>
        <h1 className="rounded-md bg-popover px-3 py-1.5 font-heading text-lg font-extrabold [font-stretch:84%]">{desk.world.name}</h1>
      </div>
    );
  return (
    <section className="atlas-panel" data-open={open || undefined} data-off-map aria-label="What is on this map">
      <header className="atlas-panel-head" {...(wide ? {} : grab)}>
        {!wide && <span className="atlas-grip" aria-hidden />}
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <Worlds />
            <p className="text-sm text-muted-foreground">
              {plural(desk.people.length, "person", "people")}, {plural(desk.happening.length, "thing", "things")} {desk.year === null ? "going on" : "that happened"}
            </p>
          </div>
          <Button variant="ghost" size="icon-sm" aria-label={wide ? "Hide the list" : open ? "Less" : "More"} aria-expanded={open} onClick={() => onOpen(!open)}>
            {wide ? <PanelLeftClose aria-hidden /> : open ? <ChevronDown aria-hidden /> : <ChevronUp aria-hidden />}
          </Button>
        </div>
        {!card && <Mine />}
      </header>
      <div ref={body} className="atlas-panel-body" inert={!wide && !open}>
        {children ?? <Lists q={q} onSearch={setQ} />}
      </div>
    </section>
  );
}

/** "Earth › Gotham City", and every other map. */
function Worlds() {
  const { world, worlds } = useDesk();
  return (
    <>
      {world.parent && (
        <nav aria-label="Where you are" className="-mb-0.5 flex items-center gap-1 text-sm">
          <Link href={world.parent.key === "earth" ? "/maps" : `/maps/${world.parent.key}`} className="font-semibold text-link hover:underline">
            {world.parent.name}
          </Link>
          <ChevronRight className="size-3.5 text-muted-foreground" aria-hidden />
          <span className="truncate text-muted-foreground" aria-current="page">
            {world.name}
          </span>
        </nav>
      )}
      <h1 className="sr-only">The Atlas: {world.name}</h1>
      <DropdownMenu>
        <DropdownMenuTrigger className="-ml-1 flex max-w-full items-center gap-1 rounded-sm px-1 text-left font-heading text-2xl leading-tight font-extrabold [font-stretch:80%] outline-none hover:text-gold-ink focus-visible:ring-3 focus-visible:ring-ring/50" aria-label={`${world.name}. Choose another map`}>
          <span className="truncate">{world.name}</span>
          <ChevronDown className="size-5 shrink-0" aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          {worlds.map((w) => (
            <DropdownMenuItem key={w.key} asChild>
              <Link href={w.key === "earth" ? "/maps" : `/maps/${w.key}`} aria-current={w.key === world.key ? "page" : undefined} className={cn("justify-between", w.key === world.key && "font-bold")}>
                {w.name}
                <span className="text-sm text-muted-foreground">{plural(w.places, "place", "places")}</span>
              </Link>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}

/** Their own characters, always within reach. */
function Mine() {
  const desk = useDesk();
  if (desk.year !== null) return null;
  if (!desk.viewerId)
    return (
      <p className="mt-2 text-sm">
        <Link href="/login" className="inline-link">
          Sign in
        </Link>{" "}
        to put your characters on the map.
      </p>
    );
  if (desk.mine.length === 0) return null;
  return (
    <ul className="atlas-mine" aria-label="Your characters">
      {desk.mine.map((m) => {
        const here = desk.people.find((p) => p.id === m.id);
        const off = m.mode === "UNKNOWN";
        return (
          <li key={m.id}>
            <button type="button" onClick={() => desk.show({ kind: "person", id: m.id }, true)} className="group flex w-17 flex-col items-center gap-1 rounded-sm p-1 outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50" aria-label={`${m.name}: ${whereLine(m.where)}`}>
              <Face name={m.name} src={m.portraitUrl} size={44} ring={here ? teamOf(desk, here.team).color : undefined} stale={off || here?.stale} />
              <span className="w-full truncate text-center text-xs leading-tight font-semibold">{m.name}</span>
              <span className="-mt-0.5 w-full truncate text-center text-xs leading-tight text-muted-foreground">{off ? "Off the grid" : m.mode === "IN_TRANSIT" ? "On the way" : m.where.place?.split(", ")[0]}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

const has = (text: string | null | undefined, q: string) => !!text && text.toLowerCase().includes(q);

function Lists({ q, onSearch }: { q: string; onSearch: (q: string) => void }) {
  const desk = useDesk();
  const typed = q.trim().toLowerCase();
  return (
    <>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <input
          type="text"
          role="searchbox"
          value={q}
          onChange={(e) => onSearch(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") onSearch("");
            if (e.key === "Enter") document.querySelector<HTMLButtonElement>("[data-results] button, [data-results] a")?.click();
          }}
          placeholder="Find a person or a place"
          aria-label="Find a person, a place or an address"
          className="h-10 w-full rounded-md border border-input bg-field px-10 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
        {q && (
          <button type="button" onClick={() => onSearch("")} className="absolute top-1/2 right-1.5 grid size-8 -translate-y-1/2 place-items-center rounded-sm text-muted-foreground hover:text-foreground" aria-label="Clear the search">
            <X className="size-4" aria-hidden />
          </button>
        )}
      </div>
      {typed ? <Results q={typed} desk={desk} /> : <Everything desk={desk} />}
    </>
  );
}

function Results({ q, desk }: { q: string; desk: Desk }) {
  const [found, setFound] = useState<{ q: string; people: Found[] } | null>(null);
  const wanted = q.length >= 2 && desk.year === null;
  useEffect(() => {
    if (!wanted) return;
    const stop = new AbortController();
    const timer = setTimeout(() => void api<{ people: Found[] }>(`/api/maps/find?q=${encodeURIComponent(q)}`, { signal: stop.signal }).then((r) => setFound({ q, people: r.people }), () => undefined), 220);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [q, wanted]);
  const people = desk.people.filter((p) => has(p.name, q)).slice(0, 8);
  const places = [...desk.place.values()].filter((p) => p.kind === "PLACE" && has(p.name, q)).slice(0, 8);
  const pins = [...desk.pin.values()].filter((p) => p.status === "APPROVED" && has(p.name, q)).slice(0, 8);
  const worlds = desk.worlds.filter((w) => w.key !== desk.world.key && has(w.name, q));
  const away = (found?.people ?? []).filter((f) => has(f.name, q) && !desk.people.some((p) => p.id === f.id));
  const nothing = people.length + places.length + pins.length + worlds.length + away.length === 0;
  const row = "flex w-full items-center gap-3 rounded-sm px-2 py-1.5 text-left outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50";
  return (
    <div data-results className="-mx-2 mt-3" role="status">
      {nothing && <p className="px-2 py-3 text-muted-foreground">{wanted && found?.q !== q ? "Looking on the other maps…" : "Nothing by that name is on the maps."}</p>}
      {people.map((p) => (
        <PersonRow key={p.id} person={p} />
      ))}
      {places.map((p) => (
        <button key={p.id} type="button" className={row} onClick={() => desk.show({ kind: "place", id: p.id }, true)}>
          <span className="grid size-9 shrink-0 place-items-center">
            <span className="size-4 rounded-full border border-foreground/40" style={{ background: p.color }} aria-hidden />
          </span>
          <span className="min-w-0 flex-1 truncate font-semibold">{p.name}</span>
        </button>
      ))}
      {pins.map((p) => (
        <button key={p.id} type="button" className={row} onClick={() => desk.show({ kind: "pin", id: p.id }, true)}>
          <span className="grid size-9 shrink-0 place-items-center rounded-md text-[#0b1220]" style={{ background: p.color ?? "#ffc629" }}>
            <PinIcon icon={p.icon} className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold">{p.name}</span>
            {p.placeId && <span className="block truncate text-sm text-muted-foreground">{desk.place.get(p.placeId)?.name}</span>}
          </span>
        </button>
      ))}
      {worlds.map((w) => (
        <Link key={w.key} href={w.key === "earth" ? "/maps" : `/maps/${w.key}`} className={row}>
          <span className="grid size-9 shrink-0 place-items-center">
            <ChevronRight className="size-5" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold">{w.name}</span>
            <span className="block text-sm text-muted-foreground">Another map</span>
          </span>
        </Link>
      ))}
      {away.map((f) => (
        <Link key={f.id} href={f.world ? `/maps/${f.world}?who=${f.id}` : `/characters/${f.id}`} className={row}>
          <Face name={f.name} src={f.face} size={36} ring={teamOf(desk, f.team).color} stale={!f.world} />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold">{f.name}</span>
            <span className="block truncate text-sm text-muted-foreground">{whereLine(f.where)}</span>
          </span>
        </Link>
      ))}
    </div>
  );
}

function Everything({ desk }: { desk: Desk }) {
  const [many, setMany] = useState(MORE);
  const places = useMemo(() => {
    const count = new Map<string, number>();
    for (const p of desk.people) if (p.at) count.set(p.at, (count.get(p.at) ?? 0) + 1);
    return [...desk.place.values()].filter((p) => p.kind === "PLACE").map((p) => ({ ...p, count: count.get(p.id) ?? 0 })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [desk.place, desk.people]);
  const past = desk.year !== null;
  const quiet = "py-4 text-muted-foreground";
  return (
    <Tabs defaultValue="people" className="mt-3 gap-2">
      <TabsList className="w-full">
        <TabsTrigger value="people">People</TabsTrigger>
        <TabsTrigger value="happening">{past ? "History" : "Happening"}</TabsTrigger>
        <TabsTrigger value="places">Places</TabsTrigger>
      </TabsList>
      <TabsContent value="people" className="-mx-2">
        {desk.people.slice(0, many).map((p) => (
          <PersonRow key={p.id} person={p} />
        ))}
        {desk.people.length > many && (
          <button type="button" className="inline-link mx-2 my-2 text-sm font-semibold" onClick={() => setMany(many + 100)}>
            Show more
          </button>
        )}
        {desk.people.length === 0 && <p className={cn(quiet, "px-2")}>{past ? "Nobody wrote down who was here that year." : "No signal from anybody here just now."}</p>}
      </TabsContent>
      <TabsContent value="happening" className="-mx-2">
        {desk.happening.map((h) => (
          <HappeningRow key={h.id} what={h} place={h.at ? desk.place.get(h.at)?.name : undefined} />
        ))}
        {desk.happening.length === 0 && <p className={cn(quiet, "px-2")}>{past ? `No timeline events recorded in Year ${desk.year}.` : "All quiet. Start a thread that is set here and it shows on the map."}</p>}
      </TabsContent>
      <TabsContent value="places" className="-mx-2">
        {desk.world.about && <p className="px-2 pt-1 pb-3">{desk.world.about}</p>}
        {places.map((p) => (
          <button key={p.id} type="button" onClick={() => desk.show({ kind: "place", id: p.id }, true)} className="flex w-full items-center gap-3 rounded-sm px-2 py-1.5 text-left outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50">
            <span className="size-4 shrink-0 rounded-full border border-foreground/40" style={{ background: desk.control[p.id] && desk.team.has(desk.control[p.id]!) ? teamOf(desk, desk.control[p.id]).color : p.color }} aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{p.name}</span>
              <span className="block truncate text-sm text-muted-foreground">{desk.control[p.id] ? heldBy(desk, desk.control[p.id], p.id) : p.hidden ? "Hidden" : "Nobody is here"}</span>
            </span>
            {p.count > 0 && <span className="num text-sm text-muted-foreground">{p.count}</span>}
          </button>
        ))}
      </TabsContent>
    </Tabs>
  );
}
