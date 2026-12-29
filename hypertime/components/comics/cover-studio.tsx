"use client";
import { ArrowLeft, ArrowRight, Palette, Redo2, Undo2, X } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { BLUR } from "@/components/avatar";
import { Pills, Slider, Tile, Toggle } from "@/components/cards/studio/parts";
import { Field, FormError, selectClass } from "@/components/field";
import Link from "@/components/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { place } from "@/lib/cards/crop";
import { api, useRequest } from "@/lib/client";
import { BACKDROPS, BORDER_KINDS, CAST_SHAPES, CAST_SLOTS, COVER, COVER_GRADES, DRESS_PLACES, fromTemplate, LOGO_EFFECTS, LOGO_PLACES, MASKS, TEASERS, TEMPLATE_KEYS, TEMPLATES, type CoverDesign, type LayerKey, type TemplateKey } from "@/lib/comics/cover-design";
import { drawCover, lettersFor, type CoverFacts } from "@/lib/comics/cover-draw";
import { LOGO_FONTS, textPath, undrawable, WARPS, type LetterFont, type Letters, type LogoFont } from "@/lib/comics/letters";
import { matchArt, paletteOf } from "@/lib/comics/palette";
import type { Studio } from "@/lib/comics/studio";
import { Colors, Layer } from "./drawer";
import { PictureField } from "./picture-field";
import { useLetters } from "./use-letters";

type Art = Studio["art"];
type State = { layout: TemplateKey; design: CoverDesign; art: Art };
const FONT_KEYS = Object.keys(LOGO_FONTS) as LogoFont[];

/** Steps back and forth through what was changed. Moving one slider is one step. */
function useSteps(first: State) {
  const [s, setS] = useState({ past: [] as State[], now: first, next: [] as State[], what: "", at: 0 });
  return {
    now: s.now,
    change: (to: State, what: string) => {
      const at = Date.now();
      setS((o) => ({ past: o.what === what && at - o.at < 900 ? o.past : [...o.past.slice(-60), o.now], now: to, next: [], what, at }));
    },
    undo: s.past.length > 0 ? () => setS((o) => ({ past: o.past.slice(0, -1), now: o.past.at(-1)!, next: [o.now, ...o.next], what: "", at: 0 })) : null,
    redo: s.next.length > 0 ? () => setS((o) => ({ past: [...o.past, o.now], now: o.next[0], next: o.next.slice(1), what: "", at: 0 })) : null,
  };
}

export function CoverStudio({ studio }: { studio: Studio }) {
  const router = useRouter();
  const { run, pending, error, fields } = useRequest();
  const { now, change, undo, redo } = useSteps({ layout: studio.layout, design: studio.design, art: studio.art });
  const [name, setName] = useState(studio.name);
  const [runId, setRunId] = useState(studio.runId);
  const [kept, setKept] = useState({ now, name, runId });
  const [open, setOpen] = useState<LayerKey | "template">(studio.id ? "logo" : "template");
  const { design, art, layout } = now;
  const dirty = kept.now !== now || kept.name !== name || kept.runId !== runId || !studio.id;
  const touched = kept.now !== now || kept.name !== name || kept.runId !== runId;
  useEffect(() => {
    if (!touched) return;
    const stay = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", stay);
    return () => removeEventListener("beforeunload", stay);
  }, [touched]);

  const facts: CoverFacts = useMemo(() => {
    const base = studio.comics.find((c) => c.id === runId)?.facts ?? studio.plain;
    return { ...base, art: art && { href: art.src, width: art.width, height: art.height }, faces: design.cast.ids.flatMap((id) => studio.faces.find((f) => f.id === id) ?? []) };
  }, [studio, runId, art, design.cast.ids]);
  const letters = useLetters([...lettersFor(design), ...(open === "template" ? TEMPLATE_KEYS.map((k) => TEMPLATES[k].look.logo.font) : []), ...(open === "logo" ? FONT_KEYS : [])]);

  const set = <K extends LayerKey>(layer: K, part: Partial<CoverDesign[K]>) => change({ ...now, design: { ...design, [layer]: { ...design[layer], ...part } } }, `${layer}:${Object.keys(part).join()}`);
  const save = () =>
    void run(async () => {
      const json = { name, layout, design, artId: art?.id ?? null, runId };
      if (studio.id) {
        await api(`/api/comics/covers/${studio.id}`, { method: "PATCH", json });
        setKept({ now, name, runId });
        toast.success("The new print is ready.");
        router.refresh();
        return;
      }
      const { id } = await api<{ id: string }>("/api/comics/covers", { json: { ...json, use: studio.use } });
      setKept({ now, name, runId });
      toast.success("Your cover is printed.");
      router.push(!studio.use && studio.back.href.includes("#variants") ? studio.back.href.replace("#", `?cover=${id}#`) : studio.back.href.startsWith("/me") ? `/comics/covers/${id}` : studio.back.href);
      router.refresh();
    });

  const [missing, problems] = [letters?.[design.logo.font] ? undrawable(letters[design.logo.font]!, design.logo.text) : [], Object.values(fields)];
  const layer = (key: LayerKey, title: string, now: string, children: ReactNode) => (
    <Layer key={key} title={title} now={now} open={open === key} onOpen={() => setOpen(key)}>
      {children}
    </Layer>
  );
  return (
    <div className="grid items-start gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,27rem)_minmax(0,1fr)]">
      <div className="cx-easel">
        <CoverPreview design={design} facts={facts} letters={letters} onMove={art ? (x, y) => set("art", { x, y }) : undefined} />
        <div className="cx-easel-tools">
          <Button variant="secondary" size="icon" onClick={undo ?? undefined} disabled={!undo} aria-label="Undo">
            <Undo2 />
          </Button>
          <Button variant="secondary" size="icon" onClick={redo ?? undefined} disabled={!redo} aria-label="Do it again">
            <Redo2 />
          </Button>
          <Button variant="gold" onClick={save} disabled={pending || !dirty || name.trim() === ""} className="flex-1" data-testid="print">
            {pending ? "Printing it..." : studio.id ? (dirty ? "Print it again" : "Printed") : "Print it"}
          </Button>
        </div>
      </div>

      <div className="min-w-0 space-y-3">
        <FormError>{error && (problems[0] ?? error)}</FormError>
        <div className="grid gap-4 pb-3 sm:grid-cols-2">
          <Field id="cover-name" label="Name" hint="For your Long Box. It is not on the cover." error={fields.name}>
            <Input id="cover-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
          </Field>
          {!design.book && (
            <Field id="cover-run" label="Made for" hint="Its rating, imprint, price and credits come from there.">
              <select id="cover-run" value={runId ?? ""} onChange={(e) => setRunId(e.target.value || null)} className={selectClass} disabled={!!studio.use}>
                <option value="">Nothing yet</option>
                {studio.comics.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>

        <Layer title="Templates" now={TEMPLATES[layout].name} open={open === "template"} onOpen={() => setOpen("template")}>
          <p className="mb-3 text-muted-foreground">Nine covers that are finished already. Your words, your art and your faces stay when you change to another one.</p>
          <Templates now={now} facts={facts} letters={letters} onPick={(key) => change({ layout: key, design: fromTemplate(key, { title: design.logo.text, design }), art }, "template")} />
        </Layer>

        {layer(
          "art",
          "Main art",
          art ? COVER_GRADES[design.art.grade] : "None yet",
          <>
            <PictureField use="COVER" label="Your picture" hint="At least 650 pixels each way. Tall pictures fill a cover best." value={art} onChange={(p) => change({ ...now, art: p, design: { ...design, art: { ...design.art, x: 0.5, y: 0.38, zoom: 1 } } }, "art-file")} />
            {art && (
              <>
                <p className="text-muted-foreground">Drag the picture on the cover to move it.</p>
                <div className="grid gap-x-6 gap-y-4 sm:grid-cols-3">
                  <Slider label="Closer" value={design.art.zoom} min={1} max={4} step={0.05} onChange={(zoom) => set("art", { zoom })} show={`${design.art.zoom.toFixed(1)}x`} />
                  <Slider label="Left and right" value={design.art.x} min={0} max={1} step={0.01} onChange={(x) => set("art", { x })} show={`${Math.round(design.art.x * 100)}%`} />
                  <Slider label="Up and down" value={design.art.y} min={0} max={1} step={0.01} onChange={(y) => set("art", { y })} show={`${Math.round(design.art.y * 100)}%`} />
                </div>
                <Pills label="Where it is" options={MASKS} value={design.art.mask} onChange={(mask) => set("art", { mask })} />
                <Pills label="How it is printed" options={COVER_GRADES} value={design.art.grade} onChange={(grade) => set("art", { grade })} />
                <Match art={art.src} onPalette={(palette) => change({ ...now, design: matchArt(design, palette) }, "match")} />
              </>
            )}
          </>,
        )}
        {layer(
          "logo",
          "Title",
          design.logo.text || "No title",
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field id="logo-text" label="The title" hint={missing.length > 0 ? `This font has no ${missing.join(" ")}. Another one might.` : "Put a / where a new line should start."}>
                <Input id="logo-text" value={design.logo.text} maxLength={60} onChange={(e) => set("logo", { text: e.target.value })} />
              </Field>
              <Field id="logo-kicker" label="Above it" hint="Small words over the title, if you want any.">
                <Input id="logo-kicker" value={design.logo.kicker} maxLength={50} onChange={(e) => set("logo", { kicker: e.target.value })} />
              </Field>
              <Field id="logo-sub" label="Below it" className="sm:col-span-2">
                <Input id="logo-sub" value={design.logo.subtitle} maxLength={70} onChange={(e) => set("logo", { subtitle: e.target.value })} />
              </Field>
            </div>
            <div role="radiogroup" aria-label="Font" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {FONT_KEYS.map((key) => (
                <Tile key={key} checked={design.logo.font === key} onSelect={() => set("logo", { font: key })} label={LOGO_FONTS[key].name}>
                  <FontSample font={letters?.[key]} text={design.logo.text.split(/[\s/]+/)[0]?.slice(0, 9) || "Comic"} />
                </Tile>
              ))}
            </div>
            <Pills label="Effect" options={LOGO_EFFECTS} value={design.logo.effect} onChange={(effect) => set("logo", { effect })} />
            <Colors
              items={[
                ["Letters", design.logo.fill, (fill) => set("logo", { fill })],
                ["Second colour", design.logo.to, (to) => set("logo", { to })],
                ["Outline", design.logo.stroke, (stroke) => set("logo", { stroke })],
                ["Shadow", design.logo.shadow, (shadow) => set("logo", { shadow })],
              ]}
            />
            <Pills label="Shape" options={names(WARPS)} value={design.logo.warp} onChange={(warp) => set("logo", { warp, bend: design.logo.bend || 40 })} />
            <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
              <Slider label="Bend" value={design.logo.warp === "none" ? 0 : design.logo.bend} min={0} max={design.logo.warp === "none" ? 0 : 100} step={5} onChange={(bend) => set("logo", { bend })} show={`${design.logo.warp === "none" ? 0 : design.logo.bend}%`} />
              <Slider label="Size" value={design.logo.size} min={40} max={100} step={2} onChange={(size) => set("logo", { size })} show={`${design.logo.size}%`} />
            </div>
            <Pills label="Where it is" options={LOGO_PLACES} value={design.logo.place} onChange={(place) => set("logo", { place })} />
          </>,
        )}
        {layer(
          "cast",
          "Faces",
          design.cast.ids.length === 0 ? "None" : `${design.cast.ids.length} of 7`,
          <>
            <Faces faces={studio.faces} ids={design.cast.ids} onChange={(ids) => set("cast", { ids })} />
            <Pills label="Where they are" options={CAST_SLOTS} value={design.cast.slot} onChange={(slot) => set("cast", { slot })} />
            <Pills label="Frames" options={CAST_SHAPES} value={design.cast.shape} onChange={(shape) => set("cast", { shape })} />
          </>,
        )}
        {layer(
          "teaser",
          "Teaser",
          design.teaser.kind === "none" ? "None" : design.teaser.text || TEASERS[design.teaser.kind],
          <>
            <Pills label="Shape" options={TEASERS} value={design.teaser.kind} onChange={(kind) => set("teaser", { kind })} />
            {design.teaser.kind !== "none" && (
              <>
                <Field id="teaser-text" label="What it shouts" hint="Such as: 1st issue! Or: Guest starring somebody who died in #4!">
                  <Input id="teaser-text" value={design.teaser.text} maxLength={70} onChange={(e) => set("teaser", { text: e.target.value })} />
                </Field>
                <Pills label="Side" options={{ left: "Left", right: "Right" }} value={design.teaser.side} onChange={(side) => set("teaser", { side })} />
                <Colors items={[["Teaser", design.teaser.fill, (fill) => set("teaser", { fill })], ["Its words", design.teaser.ink, (ink) => set("teaser", { ink })]]} />
              </>
            )}
          </>,
        )}
        {layer(
          "dress",
          design.book ? "Volume and imprint" : "Number, price and barcode",
          DRESS_PLACES[design.dress.place],
          <>
            <Pills label="Where it is" options={DRESS_PLACES} value={design.dress.place} onChange={(place) => set("dress", { place })} />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Field id="dress-number" label={design.book ? "Volume" : "Number"}>
                <Input id="dress-number" value={design.dress.number} maxLength={6} onChange={(e) => set("dress", { number: e.target.value })} />
              </Field>
              {!design.book && (
                <>
                  <Field id="dress-price" label="Price" hint={`Empty means ${facts.dress.price || "no price"}.`}>
                    <Input id="dress-price" value={design.dress.price} maxLength={16} placeholder={facts.dress.price} onChange={(e) => set("dress", { price: e.target.value })} />
                  </Field>
                  <Field id="dress-date" label="Date" hint={`Empty means ${facts.dress.coverDate || "no date"}.`}>
                    <Input id="dress-date" value={design.dress.date} maxLength={24} placeholder={facts.dress.coverDate} onChange={(e) => set("dress", { date: e.target.value })} />
                  </Field>
                </>
              )}
            </div>
            <Colors items={[["Box", design.dress.paper, (paper) => set("dress", { paper })], ["Print", design.dress.ink, (ink) => set("dress", { ink })]]} />
            {runId && !design.book && <p className="text-muted-foreground">The imprint, the barcode and the usual price are set for the whole comic, in the Interior Studio.</p>}
          </>,
        )}
        {layer(
          "credits",
          "Credits",
          design.credits.on ? "On" : "Off",
          <>
            <Toggle id="credits-on" label="Say who made it" checked={design.credits.on} onChange={(on) => set("credits", { on })} />
            {design.credits.on && (
              <>
                <Field id="credits-text" label="In your own words" hint={facts.credits ? `Empty means: ${facts.credits}` : "Empty means the credits of the comic."}>
                  <Input id="credits-text" value={design.credits.text} maxLength={140} onChange={(e) => set("credits", { text: e.target.value })} />
                </Field>
                <Colors items={[["Print", design.credits.ink, (ink) => set("credits", { ink })]]} />
              </>
            )}
          </>,
        )}
        {layer(
          "variant",
          "Variant label",
          design.variant.text || "None",
          <Field id="variant-text" label="Label" hint="For a second cover, such as: Variant cover B by you.">
            <Input id="variant-text" value={design.variant.text} maxLength={60} onChange={(e) => set("variant", { text: e.target.value })} />
          </Field>,
        )}
        {layer(
          "effects",
          "Print effects",
          [design.effects.dots && "Dots", design.effects.grain && "Grain", design.effects.lines && "Speed lines", design.effects.shade && "Shade", design.effects.wash && "Wash"].filter(Boolean).join(", ") || "None",
          <>
            <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
              {(
                [
                  ["dots", "Halftone dots"],
                  ["grain", "Old paper"],
                  ["lines", "Speed lines"],
                  ["shade", "Dark edges"],
                  ["wash", "Colour wash"],
                ] as const
              ).map(([key, label]) => (
                <Slider key={key} label={label} value={design.effects[key]} min={0} max={100} step={5} onChange={(v) => set("effects", { [key]: v })} show={`${design.effects[key]}%`} />
              ))}
            </div>
            {design.effects.wash > 0 && <Colors items={[["Wash", design.effects.washColor, (washColor) => set("effects", { washColor })]]} />}
          </>,
        )}
        {layer(
          "border",
          "Frame",
          BORDER_KINDS[design.border.kind],
          <>
            <Pills label="Around the cover" options={BORDER_KINDS} value={design.border.kind} onChange={(kind) => set("border", { kind })} />
            {design.border.kind !== "none" && <Colors items={[["Frame", design.border.color, (color) => set("border", { color })]]} />}
          </>,
        )}
        {layer(
          "backdrop",
          "Background",
          BACKDROPS[design.backdrop.kind],
          <>
            <Pills label="Behind everything" options={BACKDROPS} value={design.backdrop.kind} onChange={(kind) => set("backdrop", { kind })} />
            <Colors items={[["First colour", design.backdrop.from, (from) => set("backdrop", { from })], ["Second colour", design.backdrop.to, (to) => set("backdrop", { to })]]} />
          </>,
        )}
        <p className="pt-2 text-sm text-muted-foreground">
          {studio.about} <Link href={studio.back.href} className="inline-link">Back to {studio.back.label}</Link>
        </p>
      </div>
    </div>
  );
}

const names = <T extends Record<string, { name: string }>>(o: T) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.name])) as Record<keyof T & string, string>;

/** The cover, drawn here in the browser by the same hand that prints it. */
export function CoverPreview({ design, facts, letters, onMove }: { design: CoverDesign; facts: CoverFacts; letters: Letters | null; onMove?: (x: number, y: number) => void }) {
  const inside = useMemo(() => (letters?.[design.logo.font] && letters.print ? drawCover(design, facts, letters, "studio") : null), [design, facts, letters]);
  const from = useRef<{ x: number; y: number; at: { x: number; y: number }; size: { w: number; h: number } } | null>(null);
  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (!onMove || !facts.art) return;
    const box = e.currentTarget.getBoundingClientRect();
    const laid = place(facts.art, COVER.width / COVER.height, design.art);
    from.current = { x: e.clientX, y: e.clientY, at: { x: design.art.x, y: design.art.y }, size: { w: (box.width * laid.width) / 100, h: (box.height * laid.height) / 100 } };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    const f = from.current;
    if (!f) return;
    const keep = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 1000) / 1000;
    onMove!(keep(f.at.x - (e.clientX - f.x) / f.size.w), keep(f.at.y - (e.clientY - f.y) / f.size.h));
  };
  const end = () => void (from.current = null);
  return inside ? (
    <svg viewBox={`0 0 ${COVER.width} ${COVER.height}`} role="img" aria-label={`The cover so far: ${design.logo.text || "no title"}`} className="cx-canvas" data-drag={onMove ? "" : undefined} onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={end} data-testid="cover-preview" dangerouslySetInnerHTML={{ __html: inside }} />
  ) : (
    <div className="cx-canvas animate-pulse bg-accent" role="status" aria-label="Getting the letters out" />
  );
}

/** The nine templates, each already with this title, this art and these faces on it. */
function Templates({ now, facts, letters, onPick }: { now: State; facts: CoverFacts; letters: Letters | null; onPick: (key: TemplateKey) => void }) {
  const late = useDeferredValue(now.design);
  const drawn = useMemo(() => {
    if (!letters?.print) return null;
    return Object.fromEntries(TEMPLATE_KEYS.map((key) => {
      const design = fromTemplate(key, { title: late.logo.text || "Your title", design: late.logo.text ? late : { ...late, logo: { ...late.logo, text: "Your title" } } });
      return [key, letters[design.logo.font] ? drawCover(design, facts, letters, `t-${key}`) : null];
    }));
  }, [late, facts, letters]);
  return (
    <div role="radiogroup" aria-label="Template" className="grid grid-cols-3 gap-2 sm:grid-cols-5 xl:grid-cols-5">
      {TEMPLATE_KEYS.map((key) => (
        <button key={key} type="button" role="radio" aria-checked={now.layout === key} onClick={() => onPick(key)} title={TEMPLATES[key].about} className="rounded-md border-2 border-transparent p-1.5 text-left outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60 aria-checked:border-gold aria-checked:bg-accent">
          {drawn?.[key] ? <svg viewBox={`0 0 ${COVER.width} ${COVER.height}`} aria-hidden className="block aspect-[2/3] w-full" dangerouslySetInnerHTML={{ __html: drawn[key]! }} /> : <span className="block aspect-[2/3] w-full animate-pulse bg-accent" />}
          <span className="mt-1 block text-sm leading-tight font-bold">{TEMPLATES[key].name}</span>
        </button>
      ))}
    </div>
  );
}

function FontSample({ font, text }: { font: LetterFont | undefined; text: string }) {
  const shape = useMemo(() => (font ? textPath(font, text, { x: 100, y: 44, size: 46, align: "middle", fit: 188 }).d : ""), [font, text]);
  return (
    <svg viewBox="0 0 200 60" aria-hidden className="block h-11 w-full">
      <path d={shape} fill="currentColor" />
    </svg>
  );
}

function Faces({ faces, ids, onChange }: { faces: Studio["faces"]; ids: string[]; onChange: (ids: string[]) => void }) {
  const [q, setQ] = useState("");
  const on = ids.flatMap((id) => faces.find((f) => f.id === id) ?? []);
  const rest = faces.filter((f) => !ids.includes(f.id) && f.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 24);
  const move = (at: number, by: number) => {
    const next = [...ids];
    [next[at], next[at + by]] = [next[at + by], next[at]];
    onChange(next);
  };
  return (
    <div className="space-y-3">
      {on.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="On the cover">
          {on.map((f, i) => (
            <li key={f.id} className="w-20 overflow-hidden rounded-md bg-accent">
              <Image src={f.href} alt={f.name} width={80} height={90} placeholder="blur" blurDataURL={BLUR} className="h-20 w-full object-cover object-top" />
              <span className="flex">
                <button type="button" className="grid h-8 flex-1 place-items-center hover:bg-card disabled:opacity-30" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move ${f.name} forward`}>
                  <ArrowLeft className="size-4" />
                </button>
                <button type="button" className="grid h-8 flex-1 place-items-center hover:bg-card" onClick={() => onChange(ids.filter((id) => id !== f.id))} aria-label={`Take ${f.name} off`}>
                  <X className="size-4" />
                </button>
                <button type="button" className="grid h-8 flex-1 place-items-center hover:bg-card disabled:opacity-30" disabled={i === on.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${f.name} back`}>
                  <ArrowRight className="size-4" />
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {faces.length === 0 ? (
        <p className="text-muted-foreground">Your characters appear here, once they have a portrait. So does everybody in your comics.</p>
      ) : ids.length >= 7 ? (
        <p className="text-muted-foreground">Seven is as many as fit.</p>
      ) : (
        <>
          {faces.length > 12 && <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find a character" placeholder="Find a character" />}
          <ul className="flex flex-wrap gap-2">
            {rest.map((f) => (
              <li key={f.id}>
                <button type="button" onClick={() => onChange([...ids, f.id])} className="flex items-center gap-2 rounded-md border-2 border-input bg-card pr-3 font-semibold outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60" aria-label={`Put ${f.name} on the cover`}>
                  <Image src={f.href} alt="" width={36} height={40} placeholder="blur" blurDataURL={BLUR} className="h-10 w-9 rounded-l-sm object-cover object-top" />
                  {f.name}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/** Reads the colours out of the picture, in the browser. */
function Match({ art, onPalette }: { art: string; onPalette: (palette: string[]) => void }) {
  const [palette, setPalette] = useState<string[] | null>(null);
  useEffect(() => {
    let gone = false;
    const img = new window.Image();
    img.onload = () => {
      if (gone) return;
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 64;
      const pen = canvas.getContext("2d", { willReadFrequently: true });
      if (!pen) return;
      pen.drawImage(img, 0, 0, 64, 64);
      setPalette(paletteOf(pen.getImageData(0, 0, 64, 64).data));
    };
    img.src = art;
    return () => void (gone = true);
  }, [art]);
  if (!palette || palette.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button type="button" variant="outline" onClick={() => onPalette(palette)}>
        <Palette aria-hidden /> Use the colours of the picture
      </Button>
      <span className="flex overflow-hidden rounded-md" aria-hidden>
        {palette.map((c) => (
          <span key={c} className="h-9 w-7" style={{ background: c }} />
        ))}
      </span>
    </div>
  );
}
