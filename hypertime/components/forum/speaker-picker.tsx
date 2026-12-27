"use client";
import { Palette } from "lucide-react";
import Link from "@/components/link";
import { Portrait, UserAvatar } from "../avatar";
import { useViewer } from "../viewer-context";

export type Speaker = { id: string; name: string; alias: string | null; portraitUrl: string | null };

/** Who is talking: one of your approved characters, or you. */
export function SpeakerPicker({ speakers, value, onChange, allowSelf = true }: { speakers: Speaker[]; value: string | null; onChange: (id: string | null) => void; allowSelf?: boolean }) {
  const viewer = useViewer();
  if (!viewer) return null;
  const chip =
    "flex cursor-pointer items-center gap-2.5 rounded-md border border-input py-1.5 pr-4 pl-1.5 font-semibold transition-colors hover:bg-accent has-checked:border-gold has-checked:bg-accent has-checked:shadow-[inset_0_0_0_1px_var(--gold)] has-focus-visible:ring-3 has-focus-visible:ring-ring/60";
  return (
    <fieldset>
      <legend className="mb-2 font-bold">Speaking as</legend>
      <div className="flex flex-wrap gap-2">
        {speakers.map((s) => (
          <label key={s.id} className={chip}>
            <input type="radio" name="speaker" className="sr-only" checked={value === s.id} onChange={() => onChange(s.id)} />
            <Portrait src={s.portraitUrl} name={s.name} className="w-8" sizes="32px" />
            {s.alias || s.name}
          </label>
        ))}
        {allowSelf && (
          <label className={chip}>
            <input type="radio" name="speaker" className="sr-only" checked={value === null} onChange={() => onChange(null)} />
            <UserAvatar user={viewer} size={32} />
            {viewer.username}, out of character
          </label>
        )}
      </div>
    </fieldset>
  );
}

/** To where the box around this character's writing is made. What is being written is saved, so it is safe to go. */
export function PostLookLink({ speaker }: { speaker?: Speaker }) {
  if (!speaker) return null;
  return (
    <p className="-mt-1">
      <Link href={`/characters/${speaker.id}/card?for=posts`} className="inline-flex min-h-8 items-center gap-1.5 text-sm text-muted-foreground underline underline-offset-3 hover:text-foreground">
        <Palette className="size-4 shrink-0" aria-hidden /> Change how {speaker.alias || speaker.name}&rsquo;s posts look
      </Link>
    </p>
  );
}
