"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { api, useRequest } from "@/lib/client";
import { Field, FormError } from "../field";
import { Button } from "../ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "../ui/dialog";
import { Textarea } from "../ui/textarea";

/** Moderators: take back an approval that was already given. */
export function RejectCharacter({ character, player, npc }: { character: { id: string; name: string }; player: string; npc?: boolean }) {
  const router = useRouter();
  const { run, pending, error, fields } = useRequest();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">Reject</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle className="pr-8 text-2xl [overflow-wrap:anywhere]">Reject {character.name}?</DialogTitle>
        <DialogDescription>
          This takes back their approval. {player} can no longer post or fight as them, {npc ? "and any fight they are in ends without a winner." : "any fight they are in ends without a winner, and the announcements page says they are gone."} {player} keeps the sheet, and can change it and send it in again.
        </DialogDescription>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await api(`/api/moderation/characters/${character.id}`, { method: "DELETE", json: { reason } });
              toast.success(`${character.name} was rejected`);
              setOpen(false);
              router.refresh();
            });
          }}
        >
          <Field id="reject-reason" label="Reason" hint={`Only ${player} and the moderators see this.`} error={fields.reason}>
            <Textarea id="reject-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={1000} aria-describedby="reject-reason-note" aria-invalid={Boolean(fields.reason)} />
          </Field>
          {!fields.reason && <FormError>{error}</FormError>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="destructive" disabled={pending}>
              {pending ? "Rejecting" : npc ? "Reject NPC" : "Reject character"}
            </Button>
            <DialogClose asChild>
              <Button variant="outline">Cancel</Button>
            </DialogClose>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
