"use client";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { api, useRequest } from "@/lib/client";
import { MOST_TEAMS, type TeamMove } from "@/lib/teams";
import { Portrait } from "../avatar";
import { NpcTag } from "../characters/npc-tag";
import { FormError } from "../field";
import { Button } from "../ui/button";

type Mine = { id: string; name: string; portraitUrl: string | null; npc?: boolean; /** The main one first. */ teams: { id: string; name: string }[] };

/** Where this team stands with them, or what might keep them from joining. */
const standing = (teams: Mine["teams"], at: number) => (at === 0 ? "Main team" : at > 0 ? "Sub-team" : teams.length >= MOST_TEAMS ? "On five teams already" : teams[0] ? `With ${teams[0].name}` : "");

export function JoinPanel({ faction, characters }: { faction: { id: string; name: string }; characters: Mine[] }) {
  const router = useRouter();
  const { run, pending, error } = useRequest();
  const send = (c: Mine, move: TeamMove, said: string) =>
    run(async () => {
      await api(`/api/characters/${c.id}/faction`, { method: "PUT", json: { factionId: faction.id, move } });
      toast.success(said);
      router.refresh();
    });
  return (
    <section>
      <h2 className="mb-1.5 text-3xl">Your characters</h2>
      <p className="mb-3 text-muted-foreground">Each one can have a main team and up to four sub-teams.</p>
      <FormError>{error}</FormError>
      <ul className="space-y-1.5">
        {characters.map((c) => {
          const at = c.teams.findIndex((t) => t.id === faction.id);
          return (
            <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md bg-card p-2.5">
              <Portrait src={c.portraitUrl} name={c.name} className="w-10" sizes="40px" />
              <span className="min-w-0 flex-1 basis-32 leading-tight">
                <span className="flex items-center gap-1.5">
                  <span className="truncate font-bold">{c.name}</span>
                  {c.npc && <NpcTag />}
                </span>
                {standing(c.teams, at) && <span className="block text-sm text-muted-foreground">{standing(c.teams, at)}</span>}
              </span>
              <span className="ml-auto flex gap-1.5">
                {at > 0 && (
                  <Button size="sm" variant="ghost" disabled={pending} onClick={() => send(c, "main", `${faction.name} is now ${c.name}’s main team`)} aria-label={`${c.name}: make this the main team`}>
                    Make main
                  </Button>
                )}
                {at >= 0 ? (
                  <Button size="sm" variant="outline" disabled={pending} onClick={() => send(c, "leave", `${c.name} left ${faction.name}`)} aria-label={`${c.name}: leave`}>
                    Leave
                  </Button>
                ) : (
                  <Button size="sm" disabled={pending || c.teams.length >= MOST_TEAMS} onClick={() => send(c, "join", c.teams.length > 0 ? `${c.name} joined ${faction.name} as a sub-team` : `${c.name} joined ${faction.name}`)} aria-label={`${c.name}: join`}>
                    Join
                  </Button>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
