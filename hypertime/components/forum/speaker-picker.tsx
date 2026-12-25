"use client";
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
