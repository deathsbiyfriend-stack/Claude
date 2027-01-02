"use client";
import { Trash2, Undo2 } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import { toast } from "sonner";
import { Field, FormError, selectClass } from "@/components/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { CANON_ICONS, PIN_ICONS } from "@/lib/atlas/icons";
import type { PinView } from "@/lib/atlas/pins";
import { ATLAS, DISPUTED, INDEPENDENT } from "@/lib/atlas/rules";
import { middle, movedTo, type Geometry, type Spot } from "@/lib/atlas/shapes";
import { api, useRequest } from "@/lib/client";
import { cn } from "@/lib/utils";
import { Card } from "./cards";
import { useDesk, type Sketch } from "./desk";
import { PinIcon } from "./pin-icon";
import { forgetPlaces } from "./place-picker";

const COLORS = ["#ffc629", "#5aa9ff", "#57d08a", "#ff7a6b", "#b98bff", "#4fd8e0", "#ff9f43", "#d7dee8"];

/** Shows on the map what the form says so far, and takes the presses on it. Both end with the form. */
function useDrawing(sketch: Sketch, heard: ((spot: Spot) => void) | null) {
  const { sketch: show, listen } = useDesk();
  useEffect(() => show(sketch), [show, sketch]);
  useEffect(() => listen(heard), [listen, heard]);
  useEffect(
    () => () => {
      show(null);
      listen(null);
    },
    [show, listen],
  );
}
function Swatches({ value, onChange, name }: { value: string; onChange: (color: string) => void; name: string }) {
  const all = COLORS.includes(value) ? COLORS : [value, ...COLORS];
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Colour">
      {all.map((c) => (
        <label key={c} className="size-8 cursor-pointer rounded-full border border-foreground/30 has-checked:ring-2 has-checked:ring-foreground has-checked:ring-offset-2 has-checked:ring-offset-popover has-focus-visible:outline-2" style={{ background: c }}>
          <input type="radio" name={name} checked={c === value} onChange={() => onChange(c)} className="sr-only" aria-label={c} />
        </label>
      ))}
    </div>
  );
}
function Ask({ children, done }: { children: string; done: boolean }) {
  return <p className={cn("rounded-md border px-3 py-2.5 font-semibold", done ? "bg-well text-muted-foreground" : "border-gold bg-gold/12")}>{children}</p>;
}

/** A new address, or one of their own again. */
export function PinForm({ id }: { id?: string }) {
  const desk = useDesk();
  const ids = useId();
  const was = id ? desk.pin.get(id) : undefined;
  const [at, setAt] = useState<Spot | null>(was?.at ?? null);
  const [name, setName] = useState(was?.name ?? "");
  const [about, setAbout] = useState(was?.about ?? "");
  const [icon, setIcon] = useState(was?.icon ?? "apartment");
  const [color, setColor] = useState(was?.color ?? COLORS[0]);
  const { run, pending, error, fields } = useRequest();
  useDrawing(useMemo(() => ({ at, icon, color }), [at, icon, color]), setAt);

  const save = async () => {
    if (!at) return;
    const json = { name, about, icon, color, x: at[0], y: at[1] };
    const pin = await run(() => api<PinView>(id ? `/api/maps/pins/${id}` : `/api/maps/${desk.world.key}/pins`, { method: id ? "PATCH" : "POST", json }));
    if (!pin) return;
    if (pin.status === "APPROVED") toast.success(`${pin.name} is on the map.`);
    else toast.success("A moderator looks at it first.", { description: "You can see it on the map already. You get a message once everybody can." });
    forgetPlaces();
    await desk.refresh("places");
    desk.show({ kind: "pin", id: pin.id });
  };
  const icons = [...Object.entries(PIN_ICONS), ...(desk.staff ? CANON_ICONS.map((k) => [k, k.replace("-", " ")] as const) : [])];
  return (
    <Card title={id ? `Change ${was?.name ?? "this address"}` : "Add an address"} sub={id ? undefined : "A flat, a hideout, the shop where it all started."}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Ask done={!!at}>{at ? "Press somewhere else on the map to move it." : "Press the map where it is."}</Ask>
        <Field id={`${ids}-name`} label="Name" error={fields.name}>
          <Input id={`${ids}-name`} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required aria-invalid={!!fields.name} placeholder="Apartment 4B, 1200 Kane Street" />
        </Field>
        <Field id={`${ids}-about`} label="What people should know" error={fields.about}>
          <Textarea id={`${ids}-about`} value={about} onChange={(e) => setAbout(e.target.value)} maxLength={400} rows={3} aria-invalid={!!fields.about} />
        </Field>
        <fieldset>
          <legend className="mb-1.5 text-base font-bold">What it is</legend>
          <div className="grid grid-cols-6 gap-1.5">
            {icons.map(([key, label]) => (
              <label key={key} title={label} className="grid aspect-square cursor-pointer place-items-center rounded-md border border-input bg-field has-checked:border-gold has-checked:bg-gold/20 has-focus-visible:ring-3 has-focus-visible:ring-ring/50">
                <input type="radio" name={`${ids}-icon`} checked={icon === key} onChange={() => setIcon(key)} className="sr-only" aria-label={label} />
                <PinIcon icon={key} className="size-5" />
              </label>
            ))}
          </div>
        </fieldset>
        <Swatches value={color} onChange={setColor} name={`${ids}-color`} />
        <FormError>{error && !fields.name && !fields.about ? error : null}</FormError>
        <div className="flex gap-2">
          <Button disabled={pending || !at || name.trim().length < 2}>{id ? "Save" : "Put it on the map"}</Button>
          <Button type="button" variant="outline" onClick={() => desk.show(id ? { kind: "pin", id } : null)}>
            Cancel
          </Button>
        </div>
      </form>
    </Card>
  );
}

const COUNTED = "counted";
const NOBODY = "nobody";
/** For the staff: a place as it is drawn and described, and who holds it. */
export function PlaceForm({ id }: { id?: string }) {
  const desk = useDesk();
  const ids = useId();
  const was = id ? desk.place.get(id) : undefined;
  const [name, setName] = useState(was?.name ?? "");
  const [about, setAbout] = useState(was?.about ?? "");
  const [color, setColor] = useState(was?.color ?? COLORS[1]);
  const [zone, setZone] = useState(was?.kind === "ZONE");
  const [hidden, setHidden] = useState(was?.hidden ?? false);
  const [holder, setHolder] = useState(was?.locked ? (desk.control[was.id] ?? NOBODY) : COUNTED);
  const [round, setRound] = useState(true);
  const [center, setCenter] = useState<Spot | null>(null);
  const [radius, setRadius] = useState(Math.round(desk.world.width * 0.03));
  const [points, setPoints] = useState<Spot[]>([]);
  const [moved, setMoved] = useState<Geometry | null>(null);
  const [sure, setSure] = useState(false);
  const { run, pending, error, fields } = useRequest();

  const geometry = useMemo<Geometry | null>(() => {
    if (was) return moved ?? was.geometry;
    if (round) return center && { cx: center[0], cy: center[1], r: radius };
    return points.length >= 3 ? { points } : null;
  }, [was, moved, round, center, radius, points]);
  const heard = useMemo(
    () => (spot: Spot) => {
      if (was) setMoved(movedTo(was.geometry, spot));
      else if (round) setCenter(spot);
      else setPoints((all) => (all.length < 60 ? [...all, spot] : all));
    },
    [was, round],
  );
  useDrawing(useMemo(() => ({ geometry, color, corners: !was && !round ? points : undefined }), [geometry, color, was, round, points]), heard);

  const save = async () => {
    if (!geometry) return;
    const before = was?.locked ? (desk.control[was.id] ?? NOBODY) : COUNTED;
    const json = {
      name, about, color, isHidden: hidden, kind: zone ? "ZONE" : "PLACE",
      ...(!was || moved ? { geometry } : {}),
      ...(was && holder !== before && (holder === COUNTED ? { controlLocked: false } : { controllingFaction: holder === NOBODY ? null : holder })),
    };
    const saved = await run(() => api<{ id: string }>(id ? `/api/maps/regions/${id}` : `/api/maps/${desk.world.key}/regions`, { method: id ? "PATCH" : "POST", json }));
    if (!saved) return;
    toast.success(id ? "Saved." : `${name} is on the map.`);
    forgetPlaces();
    await desk.refresh("places");
    desk.show({ kind: "place", id: saved.id });
  };
  const remove = async () => {
    if (!(await run(() => api(`/api/maps/regions/${id}`, { method: "DELETE" })))) return;
    toast.success(`${was?.name} is gone.`);
    forgetPlaces();
    desk.show(null);
    await desk.refresh("places");
  };
  return (
    <Card title={was ? `Change ${was.name}` : "Add a place"} label={was ? "Back" : undefined} onBack={was ? () => desk.show({ kind: "place", id: was.id }) : undefined}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        {was ? (
          <Ask done>Press the map to move its middle there.</Ask>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Shape">
              {([[true, "Round"], [false, "Corner by corner"]] as const).map(([value, label]) => (
                <label key={label} className="cursor-pointer rounded-md border border-input bg-field px-3 py-2 text-center font-semibold has-checked:border-gold has-checked:bg-gold/12 has-focus-visible:ring-3 has-focus-visible:ring-ring/50">
                  <input type="radio" name={`${ids}-shape`} checked={round === value} onChange={() => setRound(value)} className="sr-only" />
                  {label}
                </label>
              ))}
            </div>
            <Ask done={!!geometry}>{round ? "Press the map where its middle is." : points.length < 3 ? "Press the map at each corner, one after the other." : `${points.length} corners. Press again to add another.`}</Ask>
            {round ? (
              <Field id={`${ids}-size`} label="How large">
                <input id={`${ids}-size`} type="range" min={10} max={Math.round(desk.world.width / 4)} value={radius} onChange={(e) => setRadius(Number(e.target.value))} className="w-full accent-gold" />
              </Field>
            ) : (
              points.length > 0 && (
                <Button type="button" size="sm" variant="outline" onClick={() => setPoints((all) => all.slice(0, -1))}>
                  <Undo2 aria-hidden /> Take the last corner back
                </Button>
              )
            )}
          </>
        )}
        <Field id={`${ids}-name`} label="Name" error={fields.name}>
          <Input id={`${ids}-name`} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required aria-invalid={!!fields.name} />
        </Field>
        <Field id={`${ids}-about`} label="What it is like" error={fields.about}>
          <Textarea id={`${ids}-about`} value={about} onChange={(e) => setAbout(e.target.value)} maxLength={400} rows={3} aria-invalid={!!fields.about} />
        </Field>
        <Swatches value={color} onChange={setColor} name={`${ids}-color`} />
        {was && !zone && (
          <Field id={`${ids}-holder`} label="Who holds it" hint="Anything but the first choice stays until somebody changes it back." error={fields.controllingFaction}>
            <select id={`${ids}-holder`} value={holder} onChange={(e) => setHolder(e.target.value)} className={selectClass}>
              <option value={COUNTED}>Whoever has the most people there</option>
              <option value={NOBODY}>Nobody</option>
              <option value={INDEPENDENT}>No team</option>
              <option value={DISPUTED}>Disputed</option>
              {desk.teams.map((t) => (
                <option key={t.slug} value={t.slug}>
                  {t.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        {!was?.opens && (
          <label className="flex items-start justify-between gap-4">
            <span>
              <span className="block font-bold">Only a stretch of streets</span>
              <span className="block text-sm text-muted-foreground">Shows with “Who runs the streets”. Nobody can be in it.</span>
            </span>
            <Switch checked={zone} onCheckedChange={setZone} className="mt-1" />
          </label>
        )}
        <label className="flex items-start justify-between gap-4">
          <span>
            <span className="block font-bold">Hide it</span>
            <span className="block text-sm text-muted-foreground">Only the staff see it, and nobody in it shows.</span>
          </span>
          <Switch checked={hidden} onCheckedChange={setHidden} className="mt-1" />
        </label>
        <FormError>{error && !Object.keys(fields).length ? error : (fields.geometry ?? null)}</FormError>
        <div className="flex flex-wrap gap-2">
          <Button disabled={pending || !geometry || name.trim().length < 2}>{was ? "Save" : "Put it on the map"}</Button>
          {was && !was.opens && (
            <Button type="button" variant={sure ? "destructive" : "outline"} disabled={pending} onClick={() => (sure ? void remove() : setSure(true))} onBlur={() => setSure(false)}>
              <Trash2 aria-hidden /> {sure ? "Press again to delete it" : "Delete"}
            </Button>
          )}
        </div>
      </form>
    </Card>
  );
}

const THREAD = /threads\/([0-9a-f-]{36})/i;
/** For the staff: something going on that no thread says by itself. */
export function NoticeForm({ placeId }: { placeId: string }) {
  const desk = useDesk();
  const ids = useId();
  const place = desk.place.get(placeId);
  const [title, setTitle] = useState("");
  const [about, setAbout] = useState("");
  const [crisis, setCrisis] = useState(false);
  const [days, setDays] = useState<number | null>(7);
  const [link, setLink] = useState("");
  const { run, pending, error, fields, setError } = useRequest();
  useDrawing(useMemo(() => ({ at: place ? middle(place.geometry) : null, color: crisis ? "#ff7a1a" : "#b98bff" }), [place, crisis]), null);
  const save = async () => {
    const threadId = link.trim() ? THREAD.exec(link)?.[1] : null;
    if (threadId === undefined) return setError("That is not a link to a thread. Copy it from the top of the browser.");
    const made = await run(() => api<{ id: string }>("/api/maps/incidents", { json: { regionId: placeId, title, about, kind: crisis ? "CRISIS" : "CUSTOM", days, threadId } }));
    if (!made) return;
    toast.success("The notice is up.");
    await desk.refresh("happening");
    desk.show({ kind: "happening", id: made.id });
  };
  return (
    <Card title="Put up a notice" sub={place?.name} label="Back" onBack={() => desk.show({ kind: "place", id: placeId })}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Field id={`${ids}-title`} label="Title" error={fields.title}>
          <Input id={`${ids}-title`} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} required aria-invalid={!!fields.title} placeholder="Blackout in the harbour" />
        </Field>
        <Field id={`${ids}-about`} label="What is going on" error={fields.about}>
          <Textarea id={`${ids}-about`} value={about} onChange={(e) => setAbout(e.target.value)} maxLength={600} rows={3} aria-invalid={!!fields.about} />
        </Field>
        <Field id={`${ids}-days`} label="How long it stays">
          <select id={`${ids}-days`} value={days ?? ""} onChange={(e) => setDays(e.target.value ? Number(e.target.value) : null)} className={selectClass}>
            {ATLAS.incidentDays.map((d) => (
              <option key={d} value={d}>
                {d === 1 ? "One day" : `${d} days`}
              </option>
            ))}
            <option value="">Until somebody takes it down</option>
          </select>
        </Field>
        <Field id={`${ids}-link`} label="Link to a thread" hint="If there is one.">
          <Input id={`${ids}-link`} value={link} onChange={(e) => setLink(e.target.value)} inputMode="url" />
        </Field>
        <label className="flex items-start justify-between gap-4">
          <span>
            <span className="block font-bold">It is a crisis</span>
            <span className="block text-sm text-muted-foreground">Comes first, in the brightest colour.</span>
          </span>
          <Switch checked={crisis} onCheckedChange={setCrisis} className="mt-1" />
        </label>
        <FormError>{error && !Object.keys(fields).length ? error : null}</FormError>
        <Button disabled={pending || title.trim().length < 3}>Put it up</Button>
      </form>
    </Card>
  );
}
