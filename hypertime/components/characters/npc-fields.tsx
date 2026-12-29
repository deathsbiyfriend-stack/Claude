"use client";
import { UserRound, UsersRound } from "lucide-react";
import Link from "@/components/link";
import { nameKey } from "@/lib/names";
import type { NpcForm } from "@/lib/npcs/cast";
import { FORUM_NPCS, NPC_ABOUT, npcCountCap, rangeWords } from "@/lib/npcs/limits";
import { cn } from "@/lib/utils";
import { AnimatedNumber } from "../animated-number";

const option = "cursor-pointer rounded-md border-2 border-input px-4 py-3 hover:bg-accent has-checked:border-gold has-checked:bg-accent has-focus-visible:ring-3 has-focus-visible:ring-ring/60";

/** Somebody they play, or supporting cast. What is on the sheet already stays when they change their mind. */
export function CastSwitch({ npc, onChange }: { npc: boolean; onChange: (npc: boolean) => void }) {
  return (
    <fieldset>
      <legend className="mb-2 text-base font-bold">Who are you making?</legend>
      <div className="grid max-w-xl grid-cols-2 gap-1 rounded-md bg-card p-1">
        {[
          { value: false, label: "Character", Icon: UserRound },
          { value: true, label: "NPC", Icon: UsersRound },
        ].map(({ value, label, Icon }) => (
          <label key={label} className="flex min-h-12 cursor-pointer items-center justify-center gap-2.5 rounded-sm text-lg font-bold text-muted-foreground transition-colors hover:text-foreground has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/60">
            <input type="radio" name="who" className="sr-only" checked={npc === value} onChange={() => onChange(value)} />
            <Icon className="size-5" aria-hidden /> {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** What stands between this sheet and being sent in, or null. The server checks all of it again. */
export function npcProblem(cast: NpcForm, sheet: { name: string; total: number; editing: boolean; sameStats: boolean; forForum: boolean | null; staff: boolean }) {
  if (sheet.staff && sheet.forForum === null && !sheet.editing) return "Choose whose NPC this is first.";
  if (sheet.forForum) return null;
  if (!sheet.editing && !cast.strongest) return "You need at least one approved character first.";
  if (!sheet.editing && cast.count >= cast.cap) return `You have ${cast.count} NPCs, and that is all you have room for.`;
  if (nameTaken(cast, sheet.name)) return `You already have an NPC called ${sheet.name.trim()}.`;
  if (!sheet.sameStats && outOfRange(cast, sheet.total)) return cast.range ? `The total has to be ${rangeWords(cast.range)}. This is ${sheet.total}.` : "Their points can only change while you have an approved character.";
  return null;
}
export const nameTaken = (cast: NpcForm, name: string) => cast.names.some((n) => nameKey(n) === nameKey(name) && nameKey(name) !== "");
export const outOfRange = (cast: NpcForm, total: number) => !cast.range || total < cast.range.floor || total > cast.range.cap;

/** What an NPC is, how much room there is, and for staff whose it will be. */
export function NpcPanel({ cast, staff, forForum, onForForum }: { cast: NpcForm; staff: boolean; forForum: boolean | null; onForForum: (forum: boolean) => void }) {
  const full = cast.count >= cast.cap;
  return (
    <div className="space-y-6">
      <div className="max-w-3xl rounded-md border-l-4 border-npc bg-card px-5 py-4">
        <p>{NPC_ABOUT}</p>
        {!forForum && (
          <dl className="mt-4 flex flex-wrap gap-x-9 gap-y-3 border-t pt-4">
            <div>
              <dt className="text-sm text-muted-foreground">Your NPCs</dt>
              <dd className={cn("num text-xl font-extrabold", full && "text-crimson-ink")}>
                {cast.count} / {cast.cap}
              </dd>
            </div>
            {cast.range && cast.strongest && (
              <div>
                <dt className="text-sm text-muted-foreground">Points in total</dt>
                <dd className="num text-xl font-extrabold">{cast.range.floor === cast.range.cap ? cast.range.cap : `${cast.range.floor} to ${cast.range.cap}`}</dd>
              </div>
            )}
            <div>
              <dt className="text-sm text-muted-foreground">When you send it</dt>
              <dd className="text-lg font-bold">{cast.trusted ? "Goes up at once" : "A moderator reads it"}</dd>
            </div>
          </dl>
        )}
      </div>
      {staff && (
        <fieldset>
          <legend className="mb-2 text-base font-bold">Whose NPC is it?</legend>
          <div className="grid max-w-3xl grid-cols-1 gap-2 sm:grid-cols-2">
            {[
              { value: false, title: "Mine", about: "One of your own cast, with the same limits as everybody has." },
              { value: true, title: "The forum’s", about: `${FORUM_NPCS} They have no limit on points.` },
            ].map((o) => (
              <label key={o.title} className={option}>
                <input type="radio" name="whose" className="sr-only" checked={forForum === o.value} onChange={() => onForForum(o.value)} />
                <span className="block text-xl font-extrabold [font-stretch:80%]">{o.title}</span>
                <span className="block text-muted-foreground">{o.about}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {!forForum && !cast.strongest && (
        <p className="max-w-3xl" role="status">
          <strong>You need at least one approved character first.</strong> How strong your NPCs can be follows from them.
        </p>
      )}
      {!forForum && cast.strongest && full && (
        <p className="max-w-3xl" role="status">
          <strong>All {cast.cap} of your places are taken.</strong> You can write the sheet now, and{" "}
          <Link href="/me/npcs" className="inline-link">
            delete somebody
          </Link>{" "}
          {cast.cap < npcCountCap(3) && (
            <>
              or{" "}
              <Link href="/boost" className="inline-link">
                boost the Discord server
              </Link>{" "}
            </>
          )}
          before you send it.
        </p>
      )}
    </div>
  );
}

/** The total next to what it may be: a bar with the part that is allowed marked on it. */
export function RangeMeter({ cast, total, same }: { cast: NpcForm; total: number; /** Nothing was changed, so nothing has to fit. */ same: boolean }) {
  if (!cast.range || !cast.strongest) return <p className="text-lg text-muted-foreground">{total} points</p>;
  const { floor, cap } = cast.range;
  const off = total < floor ? floor - total : total > cap ? total - cap : 0;
  const end = Math.max(cap * 1.25, total * 1.05);
  const at = (n: number) => `${(Math.min(n, end) / end) * 100}%`;
  return (
    <div>
      <p className="flex items-baseline gap-3" aria-live="polite">
        <AnimatedNumber value={total} className={cn("display num text-7xl", off && !same ? "text-crimson-ink" : "text-gold-ink")} />
        <span className="text-lg text-muted-foreground">{same && off ? "points, as they were" : total < floor ? `points, ${off} too few` : total > cap ? `points, ${off} too many` : "points in total"}</span>
      </p>
      <div className="relative mt-4 h-3 rounded-full bg-muted" aria-hidden>
        <span className="absolute inset-y-0 min-w-1.5 rounded-full bg-good/55" style={{ left: at(floor), right: `calc(100% - ${at(cap)})` }} />
        <span className={cn("absolute top-1/2 h-6 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full transition-[left] duration-200", off && !same ? "bg-crimson" : "bg-gold")} style={{ left: at(total) }} />
      </div>
      <p className="mt-3 text-muted-foreground">
        The total has to be <strong className="text-foreground">{rangeWords(cast.range)}</strong>, because your strongest character, {cast.strongest.name}, has {cast.strongest.total}.
      </p>
    </div>
  );
}
