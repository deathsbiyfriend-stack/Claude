"use client";
import { useEffect, useMemo, useState } from "react";
import { Picker } from "@/components/timeline/picker";
import type { WorldChoice } from "@/lib/atlas/view";
import { api } from "@/lib/client";
import { MiniMap } from "./mini-map";

/** Every place there is. Asked for once, however many forms on a page want to know. */
let asked: Promise<WorldChoice[]> | null = null;
export const askPlaces = () => (asked ??= api<{ worlds: WorldChoice[] }>("/api/maps/places").then((r) => r.worlds).catch((e) => ((asked = null), Promise.reject(e))));
/** Something on the maps has changed, so the lists have to be fetched again. */
export const forgetPlaces = () => void (asked = null);

export function usePlaces(wanted = true) {
  const [worlds, setWorlds] = useState<WorldChoice[] | null>(null);
  useEffect(() => {
    if (!wanted) return;
    let here = true;
    askPlaces().then((w) => here && setWorlds(w), () => undefined);
    return () => void (here = false);
  }, [wanted]);
  return worlds;
}
export const findPlace = (worlds: WorldChoice[] | null, id: string | null | undefined) => {
  for (const world of worlds ?? []) {
    const place = id ? world.places.find((p) => p.id === id) : undefined;
    if (place) return { world, place };
  }
  return null;
};

export type Where = { regionId: string | null; pinId: string | null };
type Props = {
  id?: string;
  label: string;
  value: Where;
  onChange: (value: Where) => void;
  /** What it says when nothing is chosen. It can be chosen again when it is given as `none`. */
  placeholder?: string;
  none?: string;
  /** Addresses in that place can be chosen as well. */
  addresses?: boolean;
  preview?: boolean;
  invalid?: boolean;
};

/** Chooses a place on any of the maps, and an address there. */
export function PlacePicker({ id, label, value, onChange, placeholder = "Choose a place", none, addresses, preview, invalid }: Props) {
  const worlds = usePlaces();
  const choices = useMemo(
    () => [
      ...(none ? [{ value: "", label: none }] : []),
      ...(worlds ?? []).flatMap((w) => w.places.map((p) => ({ value: p.id, label: p.name, note: w.name, mark: <span className="size-3 shrink-0 rounded-full border border-foreground/30" style={{ background: p.color }} aria-hidden /> }))),
    ],
    [worlds, none],
  );
  const found = findPlace(worlds, value.regionId);
  const pin = found?.place.pins.find((p) => p.id === value.pinId);
  return (
    <div className="space-y-2">
      <Picker
        id={id}
        label={label}
        value={value.regionId ? [value.regionId] : []}
        choices={choices}
        onChange={([next]) => onChange({ regionId: next || null, pinId: null })}
        placeholder={worlds ? placeholder : "Unfolding the maps…"}
        empty="No place has that name."
        invalid={invalid}
      />
      {addresses && found && found.place.pins.length > 0 && (
        <Picker
          label={`Address in ${found.place.name}`}
          value={[value.pinId ?? ""]}
          choices={[{ value: "", label: "No address in particular" }, ...found.place.pins.map((p) => ({ value: p.id, label: p.name }))]}
          onChange={([next]) => onChange({ regionId: value.regionId, pinId: next || null })}
          placeholder="No address in particular"
        />
      )}
      {preview && found && <MiniMap world={found.world} geometry={found.place.geometry} at={pin?.at} color={found.place.color} className="h-36" />}
    </div>
  );
}
