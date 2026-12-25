"use client";
import { Swords } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, useRequest } from "@/lib/client";
import { Field, FormError } from "../field";
import type { Speaker } from "../forum/speaker-picker";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "../ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";

export function ChallengeButton({ threadId, mine, others }: { threadId: string; mine: Speaker[]; others: (Speaker & { player: string })[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [attackerId, setAttacker] = useState(mine[0]?.id ?? "");
  const [defenderId, setDefender] = useState(others[0]?.id ?? "");
  const { run, pending, error } = useRequest();
  if (mine.length === 0 || others.length === 0) return null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Swords /> Challenge
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle className="text-2xl">Start a fight</DialogTitle>
        <DialogDescription>The other player has to accept before anything happens. The faster character goes first.</DialogDescription>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await api("/api/combat/challenge", { json: { threadId, attackerId, defenderId } });
              setOpen(false);
              router.refresh();
            });
          }}
        >
          <Field id="attacker" label="Your character">
            <Select value={attackerId} onValueChange={setAttacker}>
              <SelectTrigger id="attacker" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {mine.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.alias || c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field id="defender" label="Against" hint="Anyone whose character has posted in this thread.">
            <Select value={defenderId} onValueChange={setDefender}>
              <SelectTrigger id="defender" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {others.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.alias || c.name}, played by {c.player}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <FormError>{error}</FormError>
          <Button type="submit" variant="destructive" disabled={pending}>
            Send the challenge
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
