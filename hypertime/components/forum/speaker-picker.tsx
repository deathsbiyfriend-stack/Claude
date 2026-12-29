"use client";
import { ChevronDown, Palette } from "lucide-react";
import Link from "@/components/link";
import { groupSpeakers, type Speaker } from "@/lib/npcs/groups";
import { FORUM_NPCS } from "@/lib/npcs/limits";
import { Portrait, UserAvatar } from "../avatar";
import { useViewer } from "../viewer-context";

const chip =
  "flex cursor-pointer items-center gap-2.5 rounded-md border border-input py-1.5 pr-4 pl-1.5 font-semibold transition-colors hover:bg-accent has-checked:border-gold has-checked:bg-accent has-checked:shadow-[inset_0_0_0_1px_var(--gold)] has-focus-visible:ring-3 has-focus-visible:ring-ring/60";

/** Who is talking: one of your approved characters, somebody from the supporting cast, or you. */
export function SpeakerPicker({ speakers, value, onChange, allowSelf = true }: { speakers: Speaker[]; value: string | null; onChange: (id: string | null) => void; allowSelf?: boolean }) {
  const viewer = useViewer();
  if (!viewer) return null;
  const one = (s: Speaker) => (
    <label key={s.id} className={chip}>
      <input type="radio" name="speaker" className="sr-only" checked={value === s.id} onChange={() => onChange(s.id)} />
      <Portrait src={s.portraitUrl} name={s.name} className="w-8" sizes="32px" />
      <span className="min-w-0 [overflow-wrap:anywhere]">{s.alias || s.name}</span>
    </label>
  );
  const groups = groupSpeakers(speakers);
  return (
    <fieldset>
      <legend className="mb-2 font-bold">Speaking as</legend>
      <div className="flex flex-wrap gap-2">
        {groups.find((g) => g.key === "played")?.list.map(one)}
        {allowSelf && (
          <label className={chip}>
            <input type="radio" name="speaker" className="sr-only" checked={value === null} onChange={() => onChange(null)} />
            <UserAvatar user={viewer} size={32} />
            {viewer.username}, out of character
          </label>
        )}
      </div>
      {groups
        .filter((g) => g.key !== "played")
        .map((g) => {
          const chosen = g.list.find((s) => s.id === value);
          return (
            <details key={g.key} className="group mt-2.5" open={Boolean(chosen) || undefined}>
              <summary className="inline-flex min-h-9 cursor-pointer list-none items-center gap-1.5 rounded-sm font-semibold outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/60 [&::-webkit-details-marker]:hidden">
                <ChevronDown className="size-4.5 -rotate-90 transition-transform group-open:rotate-0" aria-hidden />
                {g.label} <span className="num font-normal text-muted-foreground">{g.list.length}</span>
                {chosen && <span className="font-normal text-muted-foreground group-open:hidden">, now {chosen.alias || chosen.name}</span>}
              </summary>
              {g.key === "forum" && <p className="mt-1 mb-2.5 text-sm text-muted-foreground">{FORUM_NPCS}</p>}
              <div className="mt-1.5 flex flex-wrap gap-2">{g.list.map(one)}</div>
            </details>
          );
        })}
    </fieldset>
  );
}

/** To where the box around this character's writing is made. What is being written is saved, so it is safe to go. */
export function PostLookLink({ speaker }: { speaker?: Speaker }) {
  if (!speaker || speaker.isSystemNpc) return null;
  return (
    <p className="-mt-1">
      <Link href={`/characters/${speaker.id}/card?for=posts`} className="inline-flex min-h-8 items-center gap-1.5 text-sm text-muted-foreground underline underline-offset-3 hover:text-foreground">
        <Palette className="size-4 shrink-0" aria-hidden /> Change how {speaker.alias || speaker.name}&rsquo;s posts look
      </Link>
    </p>
  );
}
