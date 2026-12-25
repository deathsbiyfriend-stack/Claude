"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { api, useRequest } from "@/lib/client";
import { Field, FormError } from "../field";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Textarea } from "../ui/textarea";

type Player = { id: string; username: string };

const LENGTHS = [
  ["1", "1 day"],
  ["3", "3 days"],
  ["7", "1 week"],
  ["30", "30 days"],
  ["never", "Permanently"],
] as const;

export function BanDialog({ player, open, onOpenChange }: { player: Player; open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const { run, pending, error, fields } = useRequest();
  const [length, setLength] = useState<string>("7");
  const [reason, setReason] = useState("");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle className="pr-8 text-2xl [overflow-wrap:anywhere]">Ban {player.username}?</DialogTitle>
        <DialogDescription>They are signed out straight away and cannot sign in. Any fight they are in ends without a winner. Their posts stay.</DialogDescription>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await api("/api/moderation/bans", { json: { userId: player.id, days: length === "never" ? null : Number(length), reason } });
              toast.success(`${player.username} is banned`);
              onOpenChange(false);
              setReason("");
              router.refresh();
            });
          }}
        >
          <Field id="ban-length" label="For how long">
            <Select value={length} onValueChange={setLength}>
              <SelectTrigger id="ban-length" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LENGTHS.map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field id="ban-reason" label="Reason" hint="They see this when they try to sign in." error={fields.reason}>
            <Textarea id="ban-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={500} aria-describedby="ban-reason-note" aria-invalid={Boolean(fields.reason)} />
          </Field>
          {!fields.reason && <FormError>{error}</FormError>}
          <div className="flex gap-2">
            <Button type="submit" variant="destructive" disabled={pending}>
              {pending ? "Banning" : "Ban player"}
            </Button>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function BanButton({ player }: { player: Player }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" className="mb-1" onClick={() => setOpen(true)}>
        Ban
      </Button>
      <BanDialog player={player} open={open} onOpenChange={setOpen} />
    </>
  );
}

export function LiftBanButton({ player }: { player: Player }) {
  const router = useRouter();
  const { run, pending, error } = useRequest();
  return (
    <div className="space-y-2">
      <Button
        variant="outline"
        size="sm"
        disabled={pending}
        onClick={() =>
          run(async () => {
            await api(`/api/moderation/bans/${player.id}`, { method: "DELETE" });
            toast.success(`${player.username} can sign in again`);
            router.refresh();
          })
        }
      >
        {pending ? "Lifting the ban" : "Lift the ban"}
      </Button>
      <FormError>{error}</FormError>
    </div>
  );
}
