"use client";
import { X } from "lucide-react";
import { MOST_TEAMS, type TeamMove } from "@/lib/teams";
import { cn } from "@/lib/utils";
import { selectClass } from "../field";
import { Button } from "../ui/button";

export type TeamChoice = { id: string; name: string; color: string };

/** Their main team, the sub-teams under it, and a list to add one from. */
export function TeamPicker({ id, teams, value, onMove, disabled = false }: { id: string; teams: TeamChoice[]; /** The main one first. */ value: readonly string[]; onMove: (team: TeamChoice, move: TeamMove) => void; disabled?: boolean }) {
  const held = value.flatMap((v) => teams.find((t) => t.id === v) ?? []);
  return (
    <div className="space-y-1.5">
      {held.length > 0 && (
        <ul className="space-y-1.5">
          {held.map((t, i) => (
            <li key={t.id} className={cn("flex items-center gap-2.5 rounded-md bg-card py-1.5 pr-1.5 pl-3", i > 0 && "ml-4")}>
              <span className="size-3 shrink-0 rounded-[2px]" style={{ background: t.color }} aria-hidden />
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block font-bold [overflow-wrap:anywhere]">{t.name}</span>
                <span className="block text-sm text-muted-foreground">{i === 0 ? "Main team" : "Sub-team"}</span>
              </span>
              {i > 0 && (
                <Button type="button" size="sm" variant="ghost" disabled={disabled} onClick={() => onMove(t, "main")} aria-label={`Make ${t.name} the main team`}>
                  Make main
                </Button>
              )}
              <Button type="button" size="icon-sm" variant="ghost" disabled={disabled} onClick={() => onMove(t, "leave")} aria-label={`Leave ${t.name}`}>
                <X />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {held.length < MOST_TEAMS ? (
        <select
          id={id}
          value=""
          disabled={disabled}
          aria-describedby={`${id}-note`}
          onChange={(e) => {
            const team = teams.find((t) => t.id === e.target.value);
            if (team) onMove(team, "join");
          }}
          className={selectClass}
        >
          <option value="">{held.length === 0 ? "Choose a main team" : "Add a sub-team"}</option>
          {teams.map((t) => !value.includes(t.id) && (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      ) : (
        <p className="text-sm text-muted-foreground">That is all five. Leave one to make room for another.</p>
      )}
    </div>
  );
}
