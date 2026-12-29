"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { api, useRequest } from "@/lib/client";
import { FormError } from "../field";
import { Button } from "../ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "../ui/dialog";

/** Makes one of their characters the one everybody else can stand against. `instead` is whoever has that place now. */
export function MakeNemesis({ character, instead, label, variant = "outline" }: { character: { id: string; name: string }; instead?: string | null; label?: string; variant?: "outline" | "destructive" }) {
  const router = useRouter();
  const { run, pending, error } = useRequest();
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={variant}>{label ?? "Make them your Nemesis"}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle className="pr-8 text-2xl [overflow-wrap:anywhere]">{character.name} as your Nemesis?</DialogTitle>
        <DialogDescription>
          They become the enemy others can team up against. You write how they fight, open a boss fight, and play them yourself. {instead ? `${instead} is your Nemesis now, and makes room for them. Their threat file and record are kept.` : "You can have one Nemesis at a time, and change your mind whenever they are not in a fight."}
        </DialogDescription>
        <FormError>{error}</FormError>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() =>
              run(async () => {
                await api("/api/nemesis/designate", { json: { characterId: character.id, replaceCurrent: Boolean(instead) } });
                setOpen(false);
                toast.success(`${character.name} is your Nemesis`, { description: "Next, write their threat file." });
                router.push("/nemesis/build");
                router.refresh();
              })
            }
          >
            {pending ? "One moment" : "Make them my Nemesis"}
          </Button>
          <DialogClose asChild>
            <Button variant="outline">Not now</Button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function StandDown({ character }: { character: { id: string; name: string } }) {
  const router = useRouter();
  const { run, pending, error } = useRequest();
  const [asking, setAsking] = useState(false);
  if (!asking)
    return (
      <Button variant="ghost" onClick={() => setAsking(true)}>
        Not my Nemesis any more
      </Button>
    );
  return (
    <span className="flex flex-wrap items-center gap-2">
      <Button
        variant="outline"
        disabled={pending}
        onClick={() =>
          run(async () => {
            await api("/api/nemesis/undesignate", { json: { characterId: character.id } });
            toast.success(`${character.name} is no longer your Nemesis`, { description: "Their threat file and record are kept, in case they come back." });
            router.refresh();
          })
        }
      >
        Yes, let them go
      </Button>
      <Button variant="ghost" onClick={() => setAsking(false)}>
        Keep them
      </Button>
      {error && <span className="font-semibold text-destructive">{error}</span>}
    </span>
  );
}
