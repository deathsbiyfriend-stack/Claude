"use client";
import { Trash2, Undo2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { api, useRequest } from "@/lib/client";
import { daysToRestore, NPC } from "@/lib/npcs/limits";
import { Field, FormError } from "../field";
import { Button } from "../ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "../ui/dialog";
import { Textarea } from "../ui/textarea";

const REASON = 280;

/** Takes an NPC out of the story, for good or for now. `small` is just a bin, for a list with many of them. */
export function DeleteNpc({ npc, small }: { npc: { id: string; name: string }; small?: boolean }) {
  const router = useRouter();
  const { run, pending, error } = useRequest();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {small ? (
          <Button variant="outline" size="icon" aria-label={`Delete ${npc.name}`}>
            <Trash2 />
          </Button>
        ) : (
          <Button variant="outline">
            <Trash2 /> Delete this NPC
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogTitle className="pr-8 text-2xl [overflow-wrap:anywhere]">Delete {npc.name}?</DialogTitle>
        <DialogDescription>They leave every list, and nobody can write or fight as them. What they already said stays, with their name crossed out. You can bring them back for {NPC.restoreDays} days, card and all.</DialogDescription>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await api(`/api/npcs/${npc.id}`, { method: "DELETE", json: { reason: reason.trim() || undefined } });
              setOpen(false);
              toast.success(`${npc.name} was deleted`, { description: `You can bring them back for ${NPC.restoreDays} days.` });
              router.refresh();
            });
          }}
        >
          <Field id="delete-reason" label="Why (optional)" hint="Only you and the staff see this.">
            <Textarea id="delete-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={REASON} className="min-h-18" aria-describedby="delete-reason-note" />
          </Field>
          <FormError>{error}</FormError>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="destructive" disabled={pending}>
              {pending ? "One moment" : "Delete them"}
            </Button>
            <DialogClose asChild>
              <Button variant="outline">Keep</Button>
            </DialogClose>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function RestoreNpc({ npc, className }: { npc: { id: string; name: string; droppedAt: Date | null }; className?: string }) {
  const router = useRouter();
  const { run, pending, error } = useRequest();
  if (!npc.droppedAt || daysToRestore(npc.droppedAt) === 0) return null;
  return (
    <div className={className}>
      <Button
        variant="outline"
        disabled={pending}
        aria-label={`Restore ${npc.name}`}
        onClick={() =>
          run(async () => {
            const { live } = await api<{ live: boolean }>(`/api/npcs/${npc.id}/restore`, { method: "POST" });
            toast.success(`${npc.name} is back`, { description: live ? "Everything is as it was." : "Everything is as it was. They still need the approval of a moderator." });
            router.refresh();
          })
        }
      >
        <Undo2 /> Restore
      </Button>
      {error && <FormError>{error}</FormError>}
    </div>
  );
}
