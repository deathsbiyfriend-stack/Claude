"use client";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { api, useRequest } from "@/lib/client";
import { Portrait } from "../avatar";
import { FormError } from "../field";
import { Button } from "../ui/button";

type Mine = { id: string; name: string; portraitUrl: string | null; factionId: string | null; factionName: string | null };

export function JoinPanel({ faction, characters }: { faction: { id: string; name: string }; characters: Mine[] }) {
  const router = useRouter();
  const { run, pending, error } = useRequest();
  const move = (c: Mine, factionId: string | null) =>
    run(async () => {
      await api(`/api/characters/${c.id}/faction`, { method: "PUT", json: { factionId } });
      toast.success(factionId ? `${c.name} joined the ${faction.name}` : `${c.name} left the ${faction.name}`);
      router.refresh();
    });
  return (
    <section>
      <h2 className="mb-3 text-3xl">Your characters</h2>
      <FormError>{error}</FormError>
      <ul className="space-y-1.5">
        {characters.map((c) => {
          const member = c.factionId === faction.id;
          return (
            <li key={c.id} className="flex items-center gap-3 rounded-md bg-card p-2.5">
              <Portrait src={c.portraitUrl} name={c.name} className="w-10" sizes="40px" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold">{c.name}</span>
                {c.factionName && !member && <span className="block truncate text-sm text-muted-foreground">Now with {c.factionName}</span>}
              </span>
              <Button size="sm" variant={member ? "outline" : "default"} disabled={pending} onClick={() => move(c, member ? null : faction.id)} aria-label={member ? `${c.name}: leave` : `${c.name}: join`}>
                {member ? "Leave" : c.factionId ? "Switch" : "Join"}
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
