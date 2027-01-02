"use client";
import { House, MapPin, Route, WifiOff } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";
import { Field, FormError } from "@/components/field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { whereLine, type Mode, type Whereabouts } from "@/lib/atlas/rules";
import { api, useRequest } from "@/lib/client";
import { cn } from "@/lib/utils";
import { Face } from "./face";
import { PlacePicker, type Where } from "./place-picker";

/** What the form starts from. Somebody who was never anywhere has none of it. */
export type Presence = { mode: Mode; regionId: string | null; pinId: string | null; homeRegionId: string | null; homePinId: string | null; toRegionId: string | null; offersMove: boolean };
export type Mover = { id: string; name: string; portraitUrl: string | null; where: Whereabouts; presence: Presence | null };
export type Moved = Presence & { characterId: string; where: Whereabouts };

const WAYS: { mode: Mode; label: string; about: string; icon: typeof MapPin }[] = [
  { mode: "CURRENT", label: "Somewhere", about: "In a place you choose", icon: MapPin },
  { mode: "HOME", label: "At home", about: "Where they live", icon: House },
  { mode: "IN_TRANSIT", label: "On the way", about: "You say when they arrive", icon: Route },
  { mode: "UNKNOWN", label: "Off the grid", about: "On no map at all", icon: WifiOff },
];

/** Where somebody is, where they live, and whether to be asked about it. */
export function WhereaboutsDialog({ who, onClose, onMoved }: { who: Mover | null; onClose: () => void; onMoved?: (moved: Moved) => void }) {
  return (
    <Dialog open={!!who} onOpenChange={(open) => !open && onClose()}>
      {who && (
        <DialogContent className="sm:max-w-lg">
          <Form key={who.id} who={who} onClose={onClose} onMoved={onMoved} />
        </DialogContent>
      )}
    </Dialog>
  );
}

function Form({ who, onClose, onMoved }: { who: Mover; onClose: () => void; onMoved?: (moved: Moved) => void }) {
  const ids = useId();
  const { run, pending, error, fields } = useRequest();
  const was = who.presence;
  // Whoever is off the grid is usually being put back on it.
  const [mode, setMode] = useState<Mode>(was && was.mode !== "UNKNOWN" ? was.mode : "CURRENT");
  const [here, setHere] = useState<Where>({ regionId: was?.regionId ?? null, pinId: was?.pinId ?? null });
  const [home, setHome] = useState<Where>({ regionId: was?.homeRegionId ?? null, pinId: was?.homePinId ?? null });
  const [to, setTo] = useState<Where>({ regionId: was?.toRegionId ?? null, pinId: null });
  const [offersMove, setOffersMove] = useState(was?.offersMove ?? true);

  const save = async (change?: object) => {
    const json = change ?? {
      mode, offersMove, homeRegionId: home.regionId, homePinId: home.pinId,
      ...(mode === "CURRENT" && here), ...(mode === "IN_TRANSIT" && { ...here, toRegionId: to.regionId }),
    };
    const moved = await run(() => api<Moved>(`/api/characters/${who.id}/presence`, { method: "PATCH", json }));
    if (!moved) return;
    toast.success(`${who.name}: ${whereLine(moved.where).replace(/^./, (c) => c.toLowerCase())}.`);
    onMoved?.(moved);
    onClose();
  };
  const missing = (mode === "CURRENT" && !here.regionId) || (mode === "HOME" && !home.regionId) || (mode === "IN_TRANSIT" && !to.regionId);

  return (
    <form
      className="contents"
      onSubmit={(e) => {
        e.preventDefault();
        e.stopPropagation();
        void save();
      }}
    >
      <DialogHeader className="flex-row items-center gap-3 pr-8">
        <Face name={who.name} src={who.portraitUrl} size={52} />
        <div className="min-w-0 space-y-1.5">
          <DialogTitle>Where is {who.name}?</DialogTitle>
          <DialogDescription>{whereLine(who.where)}. Everybody can see this.</DialogDescription>
        </div>
      </DialogHeader>
      {was?.mode === "IN_TRANSIT" && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-gold bg-gold/12 px-3 py-2.5">
          <span>{who.where.to ? `On the way to ${who.where.to}.` : "On the way."}</span>
          <Button type="button" size="sm" disabled={pending} onClick={() => void save({ mode: "CURRENT" })}>
            They have arrived
          </Button>
        </div>
      )}
      <fieldset>
        <legend className="sr-only">Where are they?</legend>
        <div className="grid grid-cols-2 gap-2">
          {WAYS.map(({ mode: value, label, about, icon: Icon }) => (
            <label key={value} className={cn("flex cursor-pointer gap-2.5 rounded-md border border-input bg-field px-3 py-2.5 has-focus-visible:ring-3 has-focus-visible:ring-ring/50", mode === value && "border-gold bg-gold/12")}>
              <input type="radio" name={`${ids}-mode`} value={value} checked={mode === value} onChange={() => setMode(value)} className="sr-only" />
              <Icon className="mt-0.5 size-4.5 shrink-0" aria-hidden />
              <span className="min-w-0">
                <span className="block leading-tight font-bold">{label}</span>
                <span className="block text-sm text-muted-foreground">{about}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {mode === "CURRENT" && (
        <Field id={`${ids}-here`} label="Where they are" error={fields.regionId ?? fields.pinId}>
          <PlacePicker id={`${ids}-here`} label="Where they are" value={here} onChange={setHere} addresses preview invalid={!!fields.regionId} />
        </Field>
      )}
      {mode === "IN_TRANSIT" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id={`${ids}-from`} label="Coming from" error={fields.regionId}>
            <PlacePicker id={`${ids}-from`} label="Coming from" value={here} onChange={setHere} none="Nobody knows" placeholder="Nobody knows" />
          </Field>
          <Field id={`${ids}-to`} label="Going to" error={fields.toRegionId}>
            <PlacePicker id={`${ids}-to`} label="Going to" value={to} onChange={setTo} invalid={!!fields.toRegionId} />
          </Field>
        </div>
      )}
      <Field id={`${ids}-home`} label="Home" hint={mode === "HOME" ? undefined : "Where they go back to. Leave it empty if nobody should know."} error={fields.homeRegionId ?? fields.homePinId}>
        <PlacePicker id={`${ids}-home`} label="Home" value={home} onChange={setHome} none="Nobody knows" placeholder="Nobody knows" addresses preview={mode === "HOME"} invalid={!!fields.homeRegionId} />
      </Field>
      <label className="flex items-start justify-between gap-4">
        <span>
          <span className="block font-bold">Ask me when they are somewhere else</span>
          <span className="block text-sm text-muted-foreground">When you write in a scene in another place, you are asked whether they have moved.</span>
        </span>
        <Switch checked={offersMove} onCheckedChange={setOffersMove} className="mt-1" />
      </label>
      <FormError>{error && !Object.keys(fields).length ? error : null}</FormError>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button disabled={pending || missing}>Save</Button>
      </DialogFooter>
    </form>
  );
}
