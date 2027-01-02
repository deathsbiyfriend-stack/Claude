"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type MouseEvent } from "react";
import { toast } from "sonner";
import { useAtlasOpen, useConnected, useSocketEvent } from "@/components/providers/socket-provider";
import { Button } from "@/components/ui/button";
import { useViewer } from "@/components/viewer-context";
import type { WorldPlan } from "@/lib/atlas/plan";
import type { Past } from "@/lib/atlas/past";
import { DISPUTED, INDEPENDENT, LAYERS_ON, LONER, type LayerKey } from "@/lib/atlas/rules";
import { pathOf, type Spot } from "@/lib/atlas/shapes";
import { isSkin, type Skin } from "@/lib/atlas/skins";
import type { AtlasView } from "@/lib/atlas/view";
import { api, errorMessage } from "@/lib/client";
import { isMod } from "@/lib/roles";
import { CrowdDetails, HappeningDetails, PersonDetails, PinDetails, PlaceDetails } from "./cards";
import { countTeams, DeskContext, teamOf, type Desk, type Open, type Sketch } from "./desk";
import { NoticeForm, PinForm, PlaceForm } from "./forms";
import { addressed, along, around, AT_THE_DOOR, bend, gather, journeys, named, occupied, sizeAt, spotsOf, stands } from "./layout";
import { Address, Label, Sign, Standing, Traveller } from "./nodes";
import { Panel } from "./panel";
import { PinIcon } from "./pin-icon";
import { Scrubber } from "./scrubber";
import { frameOf, Pinned, Stage, useStage } from "./stage";
import { Tools } from "./tools";
import { aim, CLOSEST, fitted, toScreen, toWorld, type Inset, type Size } from "./use-view";
import { WhereaboutsDialog, type Mover } from "./whereabouts";

const SKIN_KEY = "hyper-map-skin";
const LAYER_KEY = "hyper-map-layers";
const POLL = 30_000;
const NOTHING: Pick<Past, "people" | "happening" | "control"> = { people: [], happening: [], control: {} };
const WIDE = "(min-width: 900px)";
const watchWide = (tell: () => void) => {
  const query = matchMedia(WIDE);
  query.addEventListener("change", tell);
  return () => query.removeEventListener("change", tell);
};
const remember = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Somebody who keeps nothing gets the usual map next time.
  }
};
const recall = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

type Props = { view: AtlasView; /** Where to look first, from a link to somebody or something. */ focus: Open | null; start?: WorldPlan["start"]; frame?: WorldPlan["frame"]; endless?: boolean; loose: Spot };

/** One map with everybody on it. */
export function Atlas({ view, focus, start, frame, endless, loose }: Props) {
  const viewer = useViewer();
  const router = useRouter();
  const wide = useSyncExternalStore(watchWide, () => matchMedia(WIDE).matches, () => false);
  const [data, setData] = useState(view);
  const [seen, setSeen] = useState(view);
  // The page itself was fetched again, for instance after signing in.
  if (seen !== view) {
    setSeen(view);
    setData(view);
  }
  const { world } = data;
  const [open, setOpen] = useState<Open | null>(focus);
  const [drawer, setDrawer] = useState<boolean | null>(focus ? true : null);
  const panel = drawer ?? wide;
  const [skin, setSkin] = useState<Skin>(viewer?.settings.mapSkin ?? "modern");
  const [layers, setLayers] = useState<Record<LayerKey, boolean>>({ ...LAYERS_ON, pins: focus?.kind === "pin" });
  const [mover, setMover] = useState<Mover | null>(null);
  const [sketch, setSketch] = useState<Sketch | null>(null);
  const [listening, setListening] = useState(false);
  const heard = useRef<((spot: Spot) => void) | null>(null);
  const [leaving, setLeaving] = useState(false);

  // What this browser remembers. The server cannot know, so it comes a moment later.
  useEffect(() => {
    const saved = recall(SKIN_KEY);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- storage is only there in the browser
    if (!viewer && isSkin(saved)) setSkin(saved);
    try {
      const kept = JSON.parse(recall(LAYER_KEY) ?? "null") as Partial<Record<LayerKey, boolean>> | null;
      if (kept) setLayers((was) => ({ ...was, ...Object.fromEntries(Object.entries(kept).filter(([k, v]) => k in LAYERS_ON && typeof v === "boolean")), ...(was.pins && { pins: true }) }));
    } catch {
      // Not something this page wrote.
    }
  }, [viewer]);
  const chooseSkin = (next: Skin) => {
    setSkin(next);
    remember(SKIN_KEY, next);
    if (viewer) void api("/api/users/settings", { method: "PATCH", json: { mapSkin: next } }).catch((e) => toast.error(errorMessage(e)));
  };
  const chooseLayers = (next: Record<LayerKey, boolean>) => {
    setLayers(next);
    remember(LAYER_KEY, JSON.stringify(next));
  };

  // ---- Keeping up with everybody
  const key = world.key;
  const refresh = useCallback(
    async (what: "people" | "happening" | "places") => {
      try {
        const news = await api<Partial<AtlasView>>(`/api/maps/${key}${{ people: "/presence", happening: "/incidents", places: "" }[what]}`);
        setData((was) => (was.world.key === key ? { ...was, ...news } : was));
      } catch {
        // The next look gets it.
      }
    },
    [key],
  );
  useAtlasOpen();
  useSocketEvent("atlas", ({ what }) => void (document.visibilityState === "visible" && refresh(what)));
  const connected = useConnected();
  useEffect(() => {
    const look = () => document.visibilityState === "visible" && void Promise.all([refresh("people"), refresh("happening")]);
    document.addEventListener("visibilitychange", look);
    // Without the live connection, it is asked every half a minute.
    const timer = connected ? undefined : setInterval(look, POLL);
    return () => {
      document.removeEventListener("visibilitychange", look);
      clearInterval(timer);
    };
  }, [connected, refresh]);

  // ---- Another year
  const { years } = data;
  const canGoBack = years.last > 0;
  const [backOpen, setBackOpen] = useState<boolean | null>(null);
  const back = canGoBack && (backOpen ?? wide);
  const [year, setYear] = useState<number | null>(null);
  const [past, setPast] = useState<Past | null>(null);
  const kept = useRef(new Map<number, Past>());
  useEffect(() => {
    if (year === null) return;
    let here = true;
    const timer = setTimeout(
      () => {
        const known = kept.current.get(year);
        if (known) return setPast(known);
        api<Past>(`/api/maps/${key}/era/${year}`).then(
          (p) => {
            kept.current.set(year, p);
            if (here) setPast(p);
          },
          (e) => here && toast.error(errorMessage(e)),
        );
      },
      kept.current.has(year) ? 0 : 130,
    );
    return () => {
      here = false;
      clearTimeout(timer);
    };
  }, [year, key]);
  const now = year === null;
  const then = !now && past?.year === year ? past : null;
  // While a year is being looked up, the one before it stays.
  const shown: Pick<Past, "people" | "happening" | "control"> = now ? data : (then ?? past ?? NOTHING);
  const goTo = (next: number | null) => {
    setYear(next);
    if (next !== null && open && open.kind !== "place") setOpen(null);
  };

  // ---- The map
  const inset = useCallback(
    (size: Size): Inset => (wide ? { left: panel ? 372 : 16, right: 76, top: 28, bottom: back ? 104 : 28 } : { left: 12, right: size.h > size.w * 1.2 ? 12 : 58, top: size.h < 480 ? 12 : 64, bottom: Math.min(size.h * 0.6, panel ? size.h * 0.58 : size.h < 480 ? 112 : 150) }),
    [wide, panel, back],
  );
  const spots = useMemo(() => spotsOf(world.places), [world.places]);
  const place = useMemo(() => new Map(world.places.map((p) => [p.id, p])), [world.places]);
  const pin = useMemo(() => new Map(data.pins.map((p) => [p.id, p])), [data.pins]);
  const team = useMemo(() => new Map(data.teams.map((t) => [t.slug, t])), [data.teams]);
  const mine = useMemo(() => new Set(data.mine.map((m) => m.id)), [data.mine]);
  const ways = useMemo(() => journeys(shown.people, spots, loose), [shown.people, spots, loose]);

  /** The view that shows something well: a place with its surroundings, or somebody where they stand. */
  const viewOf = useCallback(
    (what: Open | null, size: Size) => {
      const over = inset(size);
      const ofPlace = (id: string | null | undefined) => {
        const found = id ? place.get(id) : undefined;
        if (!found) return id === null ? aim(loose, fitted({ x: 0, y: 0, w: world.width, h: world.height }, size, over).k * 1.5, over) : null;
        const box = around([found.geometry]);
        const wideEnough = Math.max(box.w, world.width * 0.11);
        return fitted({ x: box.x + box.w / 2 - wideEnough * 1.1, y: box.y - box.h * 0.6, w: wideEnough * 2.2, h: box.h * 2.2 }, size, over, CLOSEST * 0.75);
      };
      if (!what) return null;
      if (what.kind === "place") return ofPlace(what.id);
      if (what.kind === "pin") return pin.has(what.id) ? aim(pin.get(what.id)!.at, AT_THE_DOOR * 1.25, over) : null;
      if (what.kind === "happening") return ofPlace(shown.happening.find((h) => h.id === what.id)?.at);
      if (what.kind !== "person") return null;
      const person = shown.people.find((p) => p.id === what.id);
      const way = ways.find((w) => w.people.some((p) => p.id === what.id));
      if (way) return fitted(grown(way.from, way.to), size, over, 1.6);
      const door = person?.pin ? pin.get(person.pin) : undefined;
      return door ? aim(door.at, AT_THE_DOOR * 1.25, over) : person ? ofPlace(person.at) : null;
    },
    [inset, place, pin, loose, world.width, world.height, shown, ways],
  );
  const home = (size: Size) => fitted(frameOf(world, frame), size, inset(size));
  const first = (size: Size) => {
    const asked = viewOf(focus, size);
    if (asked) return asked;
    // A phone is too narrow for a whole world, so it opens on the part where most of it happens.
    return start && size.w < 700 ? aim(start.at, size.w / start.across, inset(size)) : home(size);
  };
  const { refs, look, level, drawn, shown: painted } = useStage(world, skin, { home, start: first, over: inset, frame, endless });
  const k = level?.k ?? 0;
  const size = sizeAt(k);

  const show = useCallback(
    (next: Open | null, fly = false) => {
      setOpen(next);
      if (next) setDrawer(true);
      if (next?.kind === "pin") setLayers((was) => (was.pins ? was : { ...was, pins: true }));
      const at = next && look.now() ? viewOf(next, look.size()) : null;
      if (!at || !next) return;
      const was = look.now()!;
      const over = inset(look.size());
      if (fly) return void look.flyTo(at);
      // Pressed on the map itself: it only moves as far as it has to, so that nothing ends up under the card.
      const spot: Spot = [at.x + (over.left - over.right) / 2 / at.k, at.y + (over.top - over.bottom) / 2 / at.k];
      const [x, y] = toScreen(was, look.size(), spot);
      if (x < over.left + 30 || x > look.size().w - over.right || y < over.top || y > look.size().h - over.bottom - 20) void look.flyTo(aim(spot, was.k, over), 380);
    },
    [look, viewOf, inset],
  );
  const enter = useCallback(
    async (to: string, placeId: string) => {
      router.prefetch(`/maps/${to}`);
      setLeaving(true);
      const spot = spots.get(placeId);
      const was = look.now();
      if (spot && was) await look.flyTo(aim(spot, Math.min(CLOSEST, was.k * 3.2), inset(look.size())), 480);
      router.push(`/maps/${to}`);
    },
    [router, spots, look, inset],
  );
  const listen = useCallback((next: ((spot: Spot) => void) | null) => {
    heard.current = next;
    setListening(!!next);
  }, []);

  const staff = isMod(viewer);
  const desk: Desk = {
    world, worlds: data.worlds, teams: data.teams, team, place, pin, people: shown.people, happening: shown.happening, control: shown.control, mine: data.mine,
    year, viewerId: viewer?.id ?? null, staff, show, move: setMover, enter, refresh, sketch: setSketch, listen,
  };

  // ---- What stands on it, for how close somebody is
  const groups = useMemo(() => (k ? gather({ people: layers.people ? shown.people : [], happening: layers.happening ? shown.happening : [], spots, pins: pin, loose, k }) : []), [k, shown, layers.people, layers.happening, spots, pin, loose]);
  const standing = useMemo(() => stands(groups, mine, k), [groups, mine, k]);
  const places = useMemo(() => world.places.filter((p) => (p.kind === "ZONE" ? layers.streets : true)), [world.places, layers.streets]);
  const labels = useMemo(() => (k ? named(places, spots, new Set(groups.flatMap((g) => g.places)), k, groups) : new Map<string, Spot>()), [k, places, spots, groups]);
  const pinned = open?.kind === "pin" || open?.kind === "pin-form" ? open.id : undefined;
  const addresses = useMemo(() => {
    const all = (k && now ? [...pin.values()] : []).filter((p) => layers.pins || p.id === pinned).filter((p) => !(sketch && p.id === pinned));
    return addressed(all, k, pinned, k ? occupied(groups, labels, places, spots, k) : []);
  }, [k, now, pin, layers.pins, pinned, sketch, groups, labels, places, spots]);

  const nameOf = (group: (typeof groups)[number]) => (group.places.length === 1 ? place.get(group.places[0])?.name : group.places.length ? `and around ${place.get(group.places[0])?.name}` : `Somewhere in ${world.name}`) ?? world.name;
  const press = (group: (typeof groups)[number]) => {
    const was = look.now();
    if (group.places.length > 1 && was) {
      const box = around(group.places.map((id) => place.get(id)!.geometry));
      const closer = fitted({ x: box.x - box.w * 0.1, y: box.y - box.h * 0.1, w: box.w * 1.2, h: box.h * 1.2 }, look.size(), inset(look.size()), CLOSEST);
      if (closer.k > was.k * 1.2) return void look.flyTo(closer);
    }
    if (group.places.length === 1) show({ kind: "place", id: group.places[0] });
    else show({ kind: "crowd", people: group.people.map((p) => p.id), title: nameOf(group).replace(/^and a/, "A") });
  };
  const has = (ids: { id: string }[]) => open?.kind === "person" && ids.some((p) => p.id === open.id);

  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    const el = e.target as Element;
    if (heard.current) {
      const box = e.currentTarget.getBoundingClientRect();
      const [x, y] = toWorld(look.now()!, look.size(), [e.clientX - box.left, e.clientY - box.top]);
      return heard.current([Math.round(Math.min(world.width, Math.max(0, x))), Math.round(Math.min(world.height, Math.max(0, y)))]);
    }
    const id = el.closest<SVGElement>("[data-place]")?.dataset.place;
    if (id) show({ kind: "place", id });
    else if (open && !el.closest("button, a")) show(null);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const step = 120;
    const keys: Record<string, () => void> = {
      ArrowLeft: () => look.panBy(-step, 0), ArrowRight: () => look.panBy(step, 0), ArrowUp: () => look.panBy(0, -step), ArrowDown: () => look.panBy(0, step),
      "+": () => look.zoomBy(1.5), "=": () => look.zoomBy(1.5), "-": () => look.zoomBy(1 / 1.5), _: () => look.zoomBy(1 / 1.5), "0": look.fit,
      Escape: () => open && show(null),
    };
    const act = keys[e.key];
    if (!act) return;
    e.preventDefault();
    act();
  };

  const selected = open?.kind === "place" || open?.kind === "place-form" ? open.id : open?.kind === "notice-form" ? open.placeId : undefined;
  const shapes = (
    <>
      <defs>
        {places.map((p) => {
          if (shown.control[p.id] !== DISPUTED) return null;
          const [a, b] = [...countTeams(shown.people, p.id).map(([slug]) => teamOf({ team }, slug).color), LONER.color, "#5b6675"];
          const w = Math.max(6, around([p.geometry]).w / 9);
          return (
            <pattern key={p.id} id={`stripes-${p.id}`} width={w * 2} height={w * 2} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width={w} height={w * 2} fill={a} />
              <rect x={w} width={w} height={w * 2} fill={b} />
            </pattern>
          );
        })}
      </defs>
      {places.map((p) => {
        if (sketch?.geometry && p.id === selected) return null;
        const zone = p.kind === "ZONE";
        const held = layers.control && !zone ? shown.control[p.id] : null;
        const color = !held ? p.color : held === DISPUTED ? "#ffffff" : held === INDEPENDENT ? LONER.color : teamOf({ team }, held).color;
        // A city this far away is a dot, like in any atlas.
        const circle = "r" in p.geometry ? p.geometry : null;
        const dot = circle && k > 0 && circle.r * k < 7.5;
        return (
          <path
            key={p.id}
            d={pathOf(dot ? { ...circle, r: Math.max(circle.r, 3.4 / k) } : p.geometry)}
            data-dot={dot || undefined}
            data-place={p.id}
            className="atlas-shape"
            data-on={p.id === selected || undefined}
            data-zone={zone || undefined}
            data-hidden={p.hidden || undefined}
            fill={held === DISPUTED ? `url(#stripes-${p.id})` : color}
            stroke={color}
            style={{ "--full": zone ? 0.26 : held ? 0.32 : 0.06 } as React.CSSProperties}
          />
        );
      })}
      {layers.people && ways.map((w) => <path key={w.key} className="atlas-way" d={`M${w.from.join(" ")}Q${bend(w.from, w.to).join(" ")} ${w.to.join(" ")}`} />)}
      {addresses.dots.length > 0 && <path className="atlas-dots" d={addresses.dots.map((p) => `M${p.at.join(" ")}h0`).join("")} />}
      {sketch?.geometry && <path d={pathOf(sketch.geometry)} className="atlas-sketch" fill={sketch.color} stroke={sketch.color} />}
      {sketch?.corners && sketch.corners.length > 0 && <path className="atlas-dots" d={sketch.corners.map((p) => `M${p.join(" ")}h0`).join("")} style={{ stroke: sketch.color }} />}
      {sketch?.corners && sketch.corners.length === 2 && <path d={`M${sketch.corners.map((p) => p.join(" ")).join("L")}`} className="atlas-sketch" stroke={sketch.color} />}
    </>
  );

  return (
    <DeskContext.Provider value={desk}>
      <div className="atlas" data-leaving={leaving || undefined} data-listening={listening || undefined} data-testid="atlas" data-zoom={k.toFixed(3)} data-size={size} data-year={year ?? "now"}>
        <Stage refs={refs} drawn={drawn} shown={painted} world={world} skin={skin} zoom={k || 1} label={`Map of ${world.name}. Arrow keys look around, plus and minus go closer and farther away, zero shows all of it.`} shapes={shapes} old={!now} onClick={onClick} onKeyDown={onKeyDown}>
          {places.map((p) => labels.has(p.id) && <Label key={p.id} at={spots.get(p.id)!} side={labels.get(p.id)!} name={p.name} opens={!!p.opens} hidden={p.hidden} zone={p.kind === "ZONE"} on={p.id === selected} onPress={() => show({ kind: "place", id: p.id })} />)}
          {addresses.signs.map((p) => (
            <Address key={p.id} pin={p} on={p.id === pinned} onPress={() => show({ kind: "pin", id: p.id })} />
          ))}
          {standing.map((s) => (
            <Standing key={s.crowd ? `crowd:${s.group.key}` : s.people[0].id} stand={s} size={size} place={nameOf(s.group)} on={has(s.people)} mine={mine} onPress={() => (s.crowd ? press(s.group) : show({ kind: "person", id: s.people[0].id }))} />
          ))}
          {groups.map(
            (g) =>
              g.happening.length > 0 && (
                <Sign
                  key={`sign:${g.key}`}
                  group={g}
                  size={size}
                  on={open?.kind === "happening" && g.happening.some((h) => h.id === open.id)}
                  onPress={() => (g.happening.length === 1 ? show({ kind: "happening", id: g.happening[0].id }) : press(g))}
                />
              ),
          )}
          {layers.people && ways.map((w) => <Traveller key={w.key} journey={w} on={has(w.people)} onPress={() => (w.people.length === 1 ? show({ kind: "person", id: w.people[0].id }) : show({ kind: "crowd", people: w.people.map((p) => p.id), title: "On the way" }))} />)}
          {sketch?.at && (
            <Pinned at={sketch.at} className="atlas-addresses atlas-on">
              {sketch.icon ? (
                <span className="atlas-sign" style={{ "--tint": sketch.color } as React.CSSProperties}>
                  <PinIcon icon={sketch.icon} className="size-4" />
                </span>
              ) : (
                <span className="atlas-here" style={{ "--tint": sketch.color } as React.CSSProperties} />
              )}
            </Pinned>
          )}
        </Stage>

        {!now && (
          <div className="atlas-banner" role="status">
            <span>
              Viewing <b>Year {year}</b>, historical.
              {then && then.happening.length === 0 && ` No timeline events recorded in Year ${year}.`}
            </span>
            <Button size="sm" variant="outline" onClick={() => goTo(null)}>
              Return to now
            </Button>
          </div>
        )}
        <Panel open={panel} onOpen={setDrawer} wide={wide}>
          {open && <Opened key={`${open.kind}:${"id" in open ? open.id : "placeId" in open ? open.placeId : ""}`} open={open} />}
        </Panel>
        {back && <Scrubber years={years} year={year} onYear={goTo} onClose={() => (setBackOpen(false), goTo(null))} />}
        <Tools look={look} layers={layers} onLayers={chooseLayers} skin={skin} onSkin={chooseSkin} canGoBack={canGoBack} back={back} onBack={(on) => (setBackOpen(on), !on && goTo(null))} />
        <WhereaboutsDialog who={mover} onClose={() => setMover(null)} onMoved={() => void refresh("people")} />
      </div>
    </DeskContext.Provider>
  );
}
/** A journey with some room around it. */
function grown(a: Spot, b: Spot) {
  const c = along(a, b, 0.5);
  const [x, y] = [Math.min(a[0], b[0], c[0]), Math.min(a[1], b[1], c[1])];
  const [w, h] = [Math.max(a[0], b[0], c[0]) - x, Math.max(a[1], b[1], c[1]) - y];
  const room = 40 + Math.max(w, h) * 0.15;
  return { x: x - room, y: y - room, w: w + room * 2, h: h + room * 2 };
}

function Opened({ open }: { open: Open }) {
  switch (open.kind) {
    case "person":
      return <PersonDetails id={open.id} />;
    case "place":
      return <PlaceDetails id={open.id} />;
    case "pin":
      return <PinDetails id={open.id} />;
    case "happening":
      return <HappeningDetails id={open.id} />;
    case "crowd":
      return <CrowdDetails people={open.people} title={open.title} />;
    case "pin-form":
      return <PinForm id={open.id} />;
    case "place-form":
      return <PlaceForm id={open.id} />;
    case "notice-form":
      return <NoticeForm placeId={open.placeId} />;
  }
}
