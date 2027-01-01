"use client";
import { Swords } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { api, useRequest } from "@/lib/client";
import { firstSpeaker, groupSpeakers, type Speaker } from "@/lib/npcs/groups";
import { mismatch } from "@/lib/scale/match";
import { PLAIN_SCALE } from "@/lib/scale/rules";
import { SizeNote } from "../scale/size-note";
import { Field, FormError } from "../field";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "../ui/dialog";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "../ui/select";

type Other = Speaker & { player: string };
const called = (c: Speaker) => c.alias || c.name;
const sizeOf = (c: Speaker) => ({ name: called(c), scale: c.stats?.scale ?? PLAIN_SCALE });

/**
 * Starts a fight with somebody in this thread, or with an NPC. Another player has to say yes first. An NPC of your own,
 * or one of the forum's, is played by you as well, so that fight starts at once.
 */
export function ChallengeButton({ threadId, mine, others }: { threadId: string; mine: Speaker[]; others: Other[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [attackerId, setAttacker] = useState((firstSpeaker(mine) ?? mine[0])?.id ?? "");
  const [picked, setPicked] = useState("");
  const { run, pending, error } = useRequest();

  const attacker = mine.find((c) => c.id === attackerId);
  // Two characters somebody plays cannot fight each other. As soon as one side is an NPC, they can.
  const own = groupSpeakers(mine.filter((c) => c.id !== attackerId && (c.isNpc || attacker?.isNpc)));
  const against = [...(others.length > 0 ? [{ key: "others", label: "In this thread", list: others as Speaker[] }] : []), ...own];
  const choices = against.flatMap((g) => g.list);
  const defenderId = choices.some((c) => c.id === picked) ? picked : (choices[0]?.id ?? "");
  const answers = others.find((c) => c.id === defenderId);
  const facing = choices.find((c) => c.id === defenderId);
  if (!attacker || (others.length === 0 && !mine.some((c) => c.isNpc))) return null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Swords /> {others.length > 0 ? "Challenge" : "Start a fight"}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle className="text-2xl">Start a fight</DialogTitle>
        <DialogDescription>{answers ? `${answers.player} has to accept before anything happens. The faster character goes first.` : "You play both sides of this one, so it starts at once. The faster character goes first."}</DialogDescription>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              const { first } = await api<{ first: string | null }>("/api/combat/challenge", { json: { threadId, attackerId, defenderId } });
              if (first) toast(`The fight is on. ${first} goes first.`);
              setOpen(false);
              router.refresh();
            });
          }}
        >
          <Field id="attacker" label="Your side">
            <Select value={attackerId} onValueChange={setAttacker}>
              <SelectTrigger id="attacker" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {groupSpeakers(mine).map((g) => (
                  <SelectGroup key={g.key}>
                    <SelectLabel>{g.label}</SelectLabel>
                    {g.list.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {called(c)}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field id="defender" label="Against" hint="Anyone whose character has posted in this thread, or an NPC.">
            <Select value={defenderId} onValueChange={setPicked}>
              <SelectTrigger id="defender" className="w-full">
                <SelectValue placeholder="Nobody is here yet" />
              </SelectTrigger>
              <SelectContent>
                {against.map((g) => (
                  <SelectGroup key={g.key}>
                    <SelectLabel>{g.label}</SelectLabel>
                    {g.list.map((c) => {
                      const player = others.find((o) => o.id === c.id)?.player;
                      return (
                        <SelectItem key={c.id} value={c.id}>
                          {called(c)}
                          {player && (c.isNpc ? `, NPC of ${player}` : `, played by ${player}`)}
                        </SelectItem>
                      );
                    })}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <SizeNote match={facing ? mismatch([sizeOf(attacker)], [sizeOf(facing)]) : null} />
          <FormError>{error}</FormError>
          <Button type="submit" variant="destructive" disabled={pending || !defenderId}>
            {answers ? "Send the challenge" : "Start the fight"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
