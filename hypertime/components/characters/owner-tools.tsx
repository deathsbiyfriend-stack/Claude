"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { api, useRequest } from "@/lib/client";
import { Field, FormError } from "../field";
import { Button } from "../ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "../ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";

const NONE = "none";

export function FactionPicker({ characterId, factions, current }: { characterId: string; factions: { id: string; name: string }[]; current: string | null }) {
  const router = useRouter();
  const { run, pending, error } = useRequest();
  const [value, setValue] = useState(current ?? NONE);
  return (
    <Field id="faction" label="Faction" error={error ?? undefined}>
      <Select
        value={value}
        disabled={pending}
        onValueChange={(next) => {
          const before = value;
          setValue(next);
          void run(() => api(`/api/characters/${characterId}/faction`, { method: "PUT", json: { factionId: next === NONE ? null : next } })).then((ok) => {
            if (!ok) return setValue(before);
            toast.success(next === NONE ? "Left the faction" : `Joined the ${factions.find((f) => f.id === next)?.name}`);
            router.refresh();
          });
        }}
      >
        <SelectTrigger id="faction" className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE}>No faction</SelectItem>
          {factions.map((f) => (
            <SelectItem key={f.id} value={f.id}>
              {f.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

/** Gives a character up. One who was never in play is deleted; anyone else leaves their threads behind. */
export function DropButton({ characterId, name, original, tokenSpent, claimed, played, welcome }: { characterId: string; name: string; original: boolean; tokenSpent: boolean; claimed: boolean; played: boolean; /** Coins that go back, because nobody ever played them. */ welcome: number }) {
  const router = useRouter();
  const { run, pending, error } = useRequest();
  const drops = claimed || played;
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">{drops ? "Drop this character" : "Delete this character"}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle className="pr-8 text-2xl [overflow-wrap:anywhere]">
          {drops ? "Drop" : "Delete"} {name}?
        </DialogTitle>
        <DialogDescription>
          {drops ? "They leave the roster and their faction, and you can no longer post or fight as them. Everything they already posted stays. " : "The sheet and its review are removed. "}
          {claimed && (original ? "The announcements page will say they have left. " : "The announcements page will say they are free to claim. ")}
          {!original ? "It frees up a canon slot. " : !tokenSpent ? "Your free place for an original opens up again. " : drops ? "" : "You get your OC token back. "}
          {welcome > 0 && `They never posted or fought, so the ${welcome} coins for a new character go back. `}
          You cannot undo this.
        </DialogDescription>
        <FormError>{error}</FormError>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() =>
              run(async () => {
                const { deleted } = await api<{ deleted: boolean }>(`/api/characters/${characterId}`, { method: "DELETE" });
                toast.success(deleted ? `${name} was deleted` : `You dropped ${name}`);
                router.push(claimed ? "/announcements" : "/");
                router.refresh();
              })
            }
          >
            {pending ? "One moment" : drops ? "Drop them" : "Delete"}
          </Button>
          <DialogClose asChild>
            <Button variant="outline">Keep</Button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
