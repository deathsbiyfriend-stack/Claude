"use client";
import { History, Layers3, LocateFixed, MapPinPlus, Minus, Plus, Shapes } from "lucide-react";
import { useId, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { HAPPENINGS, LAYERS, type LayerKey } from "@/lib/atlas/rules";
import { paletteOf, SKIN_KEYS, SKINS, type Skin } from "@/lib/atlas/skins";
import { cn } from "@/lib/utils";
import { SIGNS } from "./signs";
import { teamOf, useDesk } from "./desk";
import type { Look } from "./use-view";

type Props = { look: Look; layers: Record<LayerKey, boolean>; onLayers: (layers: Record<LayerKey, boolean>) => void; skin: Skin; onSkin: (skin: Skin) => void; canGoBack: boolean; back: boolean; onBack: (open: boolean) => void };

function Tool({ label, children, on, onClick }: { label: string; children: ReactNode; on?: boolean; onClick: () => void }) {
  return (
    <Button variant="outline" size="icon" className={cn("atlas-tool", on && "border-gold! text-gold-ink")} aria-label={label} title={label} aria-pressed={on} onClick={onClick}>
      {children}
    </Button>
  );
}

/** What somebody can do with the map itself. */
export function Tools({ look, layers, onLayers, skin, onSkin, canGoBack, back, onBack }: Props) {
  const desk = useDesk();
  const now = desk.year === null;
  return (
    <div className="atlas-tools" data-off-map role="toolbar" aria-label="Map" aria-orientation="vertical">
      <LayersButton {...{ layers, onLayers, skin, onSkin }} />
      {canGoBack && (
        <Tool label="Go back in time" on={back} onClick={() => onBack(!back)}>
          <History aria-hidden />
        </Tool>
      )}
      {desk.viewerId && now && (
        <Tool label="Add an address" onClick={() => desk.show({ kind: "pin-form" })}>
          <MapPinPlus aria-hidden />
        </Tool>
      )}
      {desk.staff && now && (
        <Tool label="Add a place" onClick={() => desk.show({ kind: "place-form" })}>
          <Shapes aria-hidden />
        </Tool>
      )}
      <span className="h-1.5" />
      <Tool label="Closer" onClick={() => look.zoomBy(1.6)}>
        <Plus aria-hidden />
      </Tool>
      <Tool label="Farther away" onClick={() => look.zoomBy(1 / 1.6)}>
        <Minus aria-hidden />
      </Tool>
      <Tool label="The whole map" onClick={look.fit}>
        <LocateFixed aria-hidden />
      </Tool>
    </div>
  );
}

function LayersButton({ layers, onLayers, skin, onSkin }: Pick<Props, "layers" | "onLayers" | "skin" | "onSkin">) {
  const desk = useDesk();
  const ids = useId();
  const zones = [...desk.place.values()].some((p) => p.kind === "ZONE");
  const holders = [...new Set(Object.values(desk.control))].filter((c) => c && desk.team.has(c)).map((c) => teamOf(desk, c));
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="icon" className="atlas-tool" aria-label="What the map shows" title="What the map shows">
          <Layers3 aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent side="left" align="start" className="max-h-[min(36rem,calc(100dvh-6rem))] w-72 gap-4 overflow-y-auto p-4" data-off-map>
        <fieldset className="space-y-2.5">
          <legend className="mb-2 font-bold">On the map</legend>
          {(Object.keys(LAYERS) as LayerKey[])
            .filter((key) => key !== "streets" || zones)
            .map((key) => (
              <label key={key} className="flex items-center justify-between gap-3 text-[0.9375rem]">
                {LAYERS[key]}
                <Switch checked={layers[key]} onCheckedChange={(on) => onLayers({ ...layers, [key]: on })} />
              </label>
            ))}
        </fieldset>
        <fieldset>
          <legend className="mb-2 font-bold">How it is drawn</legend>
          <div className="grid grid-cols-3 gap-2">
            {SKIN_KEYS.map((key) => {
              const p = paletteOf(desk.world.key === "earth" ? "gotham" : desk.world.key, key);
              return (
                <label key={key} className="cursor-pointer overflow-hidden rounded-md border border-input text-center has-checked:border-gold has-checked:ring-2 has-checked:ring-gold/60 has-focus-visible:ring-3 has-focus-visible:ring-ring">
                  <input type="radio" name={`${ids}-skin`} value={key} checked={skin === key} onChange={() => onSkin(key)} className="sr-only" />
                  <svg viewBox="0 0 60 34" className="block w-full" aria-hidden>
                    <rect width="60" height="34" fill={p.deep} />
                    <path d="M0 34V14l12-6 12 4 9-8 12 5 15-4v29Z" fill={p.urban} stroke={p.ink} strokeWidth="1" />
                    <path d="M4 30 24 10M18 34 42 7M36 34 58 8M8 14l40 20" stroke={p.avenue} strokeWidth="1.6" fill="none" />
                    <circle cx="42" cy="22" r="4" fill={p.park} />
                  </svg>
                  <span className="block px-1 py-0.5 text-xs font-semibold">{SKINS[key].name}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
        <div>
          <p className="mb-2 font-bold">What the signs mean</p>
          <ul className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm">
            {(Object.keys(HAPPENINGS) as (keyof typeof HAPPENINGS)[]).map((kind) => {
              const Icon = SIGNS[kind];
              return (
                <li key={kind} className="flex items-center gap-2">
                  <span className="grid size-5 shrink-0 place-items-center rounded-full text-[#0b1220]" style={{ background: HAPPENINGS[kind].color }}>
                    <Icon className="size-3" aria-hidden />
                  </span>
                  {HAPPENINGS[kind].name}
                </li>
              );
            })}
          </ul>
          {layers.control && holders.length > 0 && (
            <ul className="mt-3 space-y-1.5 border-t pt-3 text-sm">
              {holders.map((t) => (
                <li key={t.slug} className="flex items-center gap-2">
                  <span className="size-3.5 shrink-0 rounded-sm border border-foreground/40" style={{ background: t.color }} aria-hidden />
                  {t.name}
                </li>
              ))}
              <li className="flex items-center gap-2">
                <span className="atlas-stripes size-3.5 shrink-0 rounded-sm border border-foreground/40" aria-hidden />
                Disputed
              </li>
            </ul>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
