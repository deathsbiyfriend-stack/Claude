"use client";
import { Plus, Trash2 } from "lucide-react";
import Image from "next/image";
import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { mostZoom, place, type Shot, type Size } from "@/lib/cards/crop";
import { cardVars, LIMITS, type Design } from "@/lib/cards/design";
import { heightOf, SHAPES, type Shape } from "@/lib/cards/frames";
import type { CardPicture, CardView } from "@/lib/cards/view";
import { api, errorMessage, useRequest } from "@/lib/client";
import { cn } from "@/lib/utils";
import { IMAGE_TYPES } from "../../image-upload";
import { Button } from "../../ui/button";
import { Input } from "../../ui/input";
import { CardPortrait, SHEET } from "../picture";
import { Slider } from "./parts";

type Source = Size & { src: string };
export const sourceOf = (view: CardView, pictures: CardPicture[], shot: Shot): Source | null => pictures.find((p) => p.id === shot.picture) ?? (view.portraitUrl ? { src: view.portraitUrl, ...SHEET } : null);

/** Upload, choose, describe and delete. `none` is what stands in for having no picture of their own. */
export function PictureShelf({ characterId, pictures, most, chosen, none, onChoose, onChange }: { characterId: string; pictures: CardPicture[]; most: number; chosen: string | null; none: { label: string; src: string | null }; onChoose: (id: string | null) => void; onChange: (pictures: CardPicture[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const { run, pending, error } = useRequest();
  const current = pictures.find((p) => p.id === chosen);

  const upload = (file: File) =>
    run(async () => {
      const form = new FormData();
      form.set("file", file);
      const picture = await api<CardPicture>(`/api/characters/${characterId}/pictures`, { form });
      onChange([picture, ...pictures]);
      onChoose(picture.id);
      toast.success("Picture added", { description: picture.status === "PENDING" ? "A moderator looks at it first. Until then only you and the moderators see it, and everybody else sees the portrait from the sheet." : undefined });
    });
  const remove = (id: string) =>
    run(async () => {
      await api(`/api/characters/${characterId}/pictures/${id}`, { method: "DELETE" });
      if (chosen === id) onChoose(null);
      onChange(pictures.filter((p) => p.id !== id));
    });

  return (
    <div className="space-y-3">
      <input
        ref={input}
        type="file"
        accept={IMAGE_TYPES}
        className="sr-only"
        tabIndex={-1}
        aria-label="Add a picture for this card"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void upload(file);
        }}
      />
      <div role="radiogroup" aria-label="Picture" className="flex flex-wrap gap-2">
        <Thumb label={none.label} checked={!current} onSelect={() => onChoose(null)}>
          {none.src ? <Image src={none.src} alt="" fill sizes="80px" className="object-cover object-top" /> : <span className="grid h-full place-items-center p-1 text-center text-sm font-bold">{none.label}</span>}
        </Thumb>
        {pictures.map((p) => (
          <Thumb key={p.id} label={p.alt || "Picture"} checked={p.id === chosen} disabled={p.status === "DENIED"} onSelect={() => onChoose(p.id)}>
            <Image src={p.src} alt="" fill sizes="80px" className={cn("object-cover", p.status === "DENIED" && "opacity-30 grayscale")} />
            {p.status !== "APPROVED" && <span className={cn("absolute inset-x-0 bottom-0 py-0.5 text-center text-xs font-bold text-white", p.status === "DENIED" ? "bg-destructive" : "bg-black/75")}>{p.status === "DENIED" ? "Turned down" : "In review"}</span>}
          </Thumb>
        ))}
        {pictures.length < most && (
          <button type="button" disabled={pending} onClick={() => input.current?.click()} className="flex h-24 w-20 flex-col items-center justify-center gap-1 rounded-md border-2 border-dashed border-input text-sm font-bold outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60 disabled:opacity-60">
            <Plus className="size-5" aria-hidden />
            {pending ? "Uploading" : "Add"}
          </button>
        )}
      </div>
      {error ? (
        <p role="alert" className="font-semibold text-destructive">
          {error}
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">JPEG, PNG or WebP, up to 6 MB and at least 128 pixels on its longest side. Bigger is sharper.</p>
      )}
      {pictures.filter((p) => p.status === "DENIED").map((p) => (
        <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2">
          <p className="min-w-0">
            <strong>A picture was turned down.</strong> {p.comment}
          </p>
          <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => void remove(p.id)}>
            Delete it
          </Button>
        </div>
      ))}
      {current && (
        <div className="flex items-end gap-2">
          <Describe key={current.id} characterId={characterId} picture={current} onSaved={(alt) => onChange(pictures.map((p) => (p.id === current.id ? { ...p, alt } : p)))} />
          <Button type="button" variant="outline" size="icon" className="size-10 shrink-0" aria-label="Delete this picture" title="Delete this picture" disabled={pending} onClick={() => void remove(current.id)}>
            <Trash2 />
          </Button>
        </div>
      )}
    </div>
  );
}

function Thumb({ label, checked, disabled, onSelect, children }: { label: string; checked: boolean; disabled?: boolean; onSelect: () => void; children: ReactNode }) {
  return (
    <button type="button" role="radio" aria-checked={checked} aria-label={label} title={label} disabled={disabled} onClick={onSelect} className="relative h-24 w-20 overflow-hidden rounded-md border-2 border-input bg-well outline-none focus-visible:ring-3 focus-visible:ring-ring/60 aria-checked:border-gold aria-checked:ring-2 aria-checked:ring-gold">
      {children}
    </button>
  );
}

/** For anybody who cannot see the picture. Saved when they leave the field. */
function Describe({ characterId, picture, onSaved }: { characterId: string; picture: CardPicture; onSaved: (alt: string) => void }) {
  const [alt, setAlt] = useState(picture.alt);
  const save = () => {
    const next = alt.trim();
    if (next === picture.alt) return;
    api(`/api/characters/${characterId}/pictures/${picture.id}`, { method: "PATCH", json: { alt: next } }).then(() => onSaved(next), (e) => toast.error(errorMessage(e)));
  };
  return (
    <label className="block min-w-0 flex-1">
      <span className="font-bold">What is in it?</span>
      <span className="mb-1.5 block text-sm text-muted-foreground">Read out to people who cannot see it.</span>
      <Input value={alt} maxLength={LIMITS.alt} onChange={(e) => setAlt(e.target.value)} onBlur={save} />
    </label>
  );
}

/** Drag to the part that matters. The bright area is what the card shows. */
export function Focus({ source, ratio, shot, onChange }: { source: Source; ratio: number; shot: Shot; onChange: (shot: Shot) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const most = mostZoom(source, ratio);
  const zoom = Math.min(shot.zoom, most);
  const at = place(source, ratio, { ...shot, zoom });
  const seen: CSSProperties = { left: `${(-at.left / at.width) * 100}%`, top: `${(-at.top / at.height) * 100}%`, width: `${10_000 / at.width}%`, height: `${10_000 / at.height}%` };
  const move = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    const part = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 1000) / 1000;
    onChange({ ...shot, zoom, x: part((e.clientX - r.left) / r.width), y: part((e.clientY - r.top) / r.height) });
  };
  const step = (e: KeyboardEvent) => {
    const by = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, -0.02], ArrowDown: [0, 0.02] }[e.key];
    if (!by) return;
    e.preventDefault();
    const part = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 1000) / 1000;
    onChange({ ...shot, zoom, x: part(shot.x + by[0]), y: part(shot.y + by[1]) });
  };
  return (
    <div className="space-y-3">
      <div
        ref={box}
        className="relative mx-auto max-w-full cursor-crosshair touch-none overflow-hidden rounded-md bg-well select-none"
        style={{ aspectRatio: `${source.width} / ${source.height}`, width: `min(100%, ${Math.round((source.width / source.height) * 340)}px)` }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          move(e);
        }}
        onPointerMove={(e) => e.buttons > 0 && move(e)}
        data-testid="focus"
      >
        <Image src={source.src} alt="" fill sizes="480px" draggable={false} className="object-cover" />
        <span className="pointer-events-none absolute border-2 border-white shadow-[0_0_0_999px_rgb(0_0_0/0.62)]" style={seen} />
        <button
          type="button"
          onKeyDown={step}
          aria-label={`The point that matters: ${Math.round(shot.x * 100)}% across and ${Math.round(shot.y * 100)}% down. Move it with the arrow keys.`}
          className="absolute size-7 -translate-1/2 rounded-full border-3 border-white bg-gold shadow-[0_0_0_2px_black] outline-none focus-visible:ring-4 focus-visible:ring-ring"
          style={{ left: `${shot.x * 100}%`, top: `${shot.y * 100}%` }}
        />
      </div>
      <Slider label="Closer" value={zoom} min={1} max={most} step={0.1} show={most > 1 ? `${zoom.toFixed(1)} ×` : "This picture is too small to go closer"} onChange={(z) => onChange({ ...shot, zoom: z })} />
    </div>
  );
}

const CROPS: { name: string; design: (d: Design) => Partial<Design> }[] = [
  { name: "This frame", design: () => ({}) },
  { name: "Square", design: () => ({ frame: "square", shape: "square" }) },
  { name: "Circle", design: () => ({ frame: "circle" }) },
  { name: "Wide", design: () => ({ frame: "rounded", shape: "wide" }) },
];
/** The same point in a few other shapes, to show that it will hold up if they change frames later. */
export function CropRow({ view, design }: { view: CardView; design: Design }) {
  return (
    <ul className="flex flex-wrap items-end gap-3" style={cardVars(design) as CSSProperties}>
      {CROPS.map((c) => (
        <li key={c.name} className="w-18 space-y-1.5 text-center text-sm text-muted-foreground">
          <span className="block text-[8px]">
            <CardPortrait view={view} design={{ ...design, ...c.design(design), aura: "none", line: "thin" }} px={72} />
          </span>
          {c.name}
        </li>
      ))}
    </ul>
  );
}
export const ratioOf = (design: Design) => 100 / heightOf(design.frame, design.shape as Shape);
export const SHAPE_NAMES = Object.fromEntries(Object.entries(SHAPES).map(([key, s]) => [key, s.name])) as Record<Shape, string>;
