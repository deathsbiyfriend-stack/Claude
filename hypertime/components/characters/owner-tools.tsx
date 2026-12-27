"use client";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { api, useRequest } from "@/lib/client";
import { TeamPicker, type TeamChoice } from "../factions/team-picker";
import { Field, FormError } from "../field";
import { Button } from "../ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "../ui/dialog";

/** Which teams they are on. Each press is saved straight away, and nobody has to approve it. */
export function CharacterTeams({ characterId, name, factions, current }: { characterId: string; name: string; factions: TeamChoice[]; current: string[] }) {
  const router = useRouter();
  const { run, pending, error } = useRequest();
  const said = { join: current.length > 0 ? "is now a sub-team" : "is now the main team", main: "is now the main team" };
  return (
    <Field id="teams" label="Teams" hint={`${name} can have a main team and up to four sub-teams. Change them whenever you like.`} error={error ?? undefined}>
      <TeamPicker
        id="teams"
        teams={factions}
        value={current}
        disabled={pending}
        onMove={(team, move) =>
          run(async () => {
            await api(`/api/characters/${characterId}/faction`, { method: "PUT", json: { factionId: team.id, move } });
            toast.success(move === "leave" ? `${name} left ${team.name}` : `${team.name} ${said[move]}`);
            router.refresh();
          })
        }
      />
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
          {drops ? "They leave the roster and their teams, and you can no longer post or fight as them. Everything they already posted stays. " : "The sheet and its review are removed. "}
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
