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

export function WithdrawButton({ characterId, name, original }: { characterId: string; name: string; original: boolean }) {
  const router = useRouter();
  const { run, pending, error } = useRequest();
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">Delete this character</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle className="text-2xl">Delete {name}?</DialogTitle>
        <DialogDescription>The sheet and its review are removed. This cannot be undone. {original ? "If they were never approved, you get your OC token back." : "It frees up a canon slot."}</DialogDescription>
        <FormError>{error}</FormError>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() =>
              run(async () => {
                await api(`/api/characters/${characterId}`, { method: "DELETE" });
                toast.success(`${name} was deleted`);
                router.push("/");
                router.refresh();
              })
            }
          >
            Delete
          </Button>
          <DialogClose asChild>
            <Button variant="outline">Keep</Button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
