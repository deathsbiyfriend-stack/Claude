"use client";
import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import { UserAvatar } from "@/components/avatar";
import { Field, FormError } from "@/components/field";
import { ImageUpload } from "@/components/image-upload";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { api, errorMessage, useRequest } from "@/lib/client";
import type { Settings } from "@/lib/settings";

/** Each switch saves on its own. The page refreshes afterwards so theme and motion change everywhere. */
export function SettingsForm({ settings }: { settings: Settings }) {
  const router = useRouter();
  const [current, apply] = useOptimistic(settings, (s, patch: Partial<Settings>) => ({ ...s, ...patch }));
  const [, start] = useTransition();
  const save = (patch: Partial<Settings>) =>
    start(async () => {
      apply(patch);
      // The class comes from the server on the next load. Setting it here too makes the switch instant.
      if (patch.theme) document.documentElement.classList.toggle("dark", patch.theme === "dark");
      try {
        await api("/api/users/settings", { method: "PATCH", json: patch });
        router.refresh();
      } catch (e) {
        toast.error(errorMessage(e));
      }
    });

  return (
    <div className="space-y-9">
      <Choice legend="Theme" name="theme" value={current.theme} onChange={(theme) => save({ theme })} options={[{ value: "dark", label: "Midnight" }, { value: "light", label: "Daily edition" }]} />
      <Choice
        legend="Animation"
        name="animationLevel"
        value={current.animationLevel}
        onChange={(animationLevel) => save({ animationLevel })}
        options={[{ value: "full", label: "Full" }, { value: "reduced", label: "Reduced" }]}
        hint="Full still follows your device if it asks for less motion."
      />
      <div className="divide-y border-y">
        <Toggle label="Plain posts" hint="Show every post in the forum’s own colours and fonts, whatever look its writer chose." checked={current.plainPosts} onChange={(plainPosts) => save({ plainPosts })} />
        <Toggle label="Play thread themes" hint="When a thread has a theme song, start it as you open the thread." checked={current.musicAutoplay} onChange={(musicAutoplay) => save({ musicAutoplay })} />
        <Toggle label="Review results" hint="Pop up as soon as a moderator approves or returns your work. They always reach your notifications." checked={current.notifications.modApproval} onChange={(modApproval) => save({ notifications: { ...current.notifications, modApproval } })} />
        <Toggle label="Mentions" hint="Tell me when someone writes @ and my name." checked={current.notifications.mentions} onChange={(mentions) => save({ notifications: { ...current.notifications, mentions } })} />
        <Toggle label="Your turn" hint="Tell me once when somebody writes in a scene and it becomes the turn of one of my characters." checked={current.notifications.turns} onChange={(turns) => save({ notifications: { ...current.notifications, turns } })} />
      </div>
    </div>
  );
}

export function Choice<T extends string>({ legend, name, value, options, onChange, hint }: { legend: string; name: string; value: T; options: { value: T; label: string }[]; onChange: (value: T) => void; hint?: ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-2.5 text-lg font-bold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label key={o.value} className="cursor-pointer rounded-md border-2 border-input px-5 py-2.5 font-bold hover:bg-accent has-checked:border-gold has-checked:bg-accent has-focus-visible:ring-3 has-focus-visible:ring-ring/60">
            <input type="radio" name={name} className="sr-only" checked={value === o.value} onChange={() => onChange(o.value)} />
            {o.label}
          </label>
        ))}
      </div>
      {hint && <p className="mt-2 text-sm text-muted-foreground">{hint}</p>}
    </fieldset>
  );
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-6 py-4">
      <span>
        <span className="block text-lg font-bold">{label}</span>
        <span className="block text-muted-foreground">{hint}</span>
      </span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  );
}

export function ProfileForm({ user }: { user: { username: string; avatarUrl: string | null; bio: string | null; themeSongUrl: string | null } }) {
  const router = useRouter();
  const { run, pending, error, fields } = useRequest();
  const [avatarUrl, setAvatar] = useState(user.avatarUrl);
  const [bio, setBio] = useState(user.bio ?? "");
  const [song, setSong] = useState(user.themeSongUrl ?? "");
  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          await api("/api/users/profile", { method: "PATCH", json: { avatarUrl: avatarUrl ?? "", bio, themeSongUrl: song.trim() } });
          toast.success("Profile saved");
          router.refresh();
        });
      }}
    >
      <div className="flex items-center gap-5">
        <UserAvatar user={{ username: user.username, avatarUrl }} size={88} />
        <ImageUpload kind="avatar" value={avatarUrl} onChange={setAvatar} label="Upload an avatar" />
      </div>
      <Field id="bio" label="Bio" error={fields.bio} hint={`${bio.length} of 1000 characters`}>
        <Textarea id="bio" value={bio} onChange={(e) => setBio(e.target.value)} rows={5} maxLength={1000} aria-describedby="bio-note" />
      </Field>
      <Field id="song" label="Theme song (optional)" error={fields.themeSongUrl} hint="A YouTube link, or a link to an audio file ending in .mp3, .ogg or .m4a. It plays on your profile when someone presses play.">
        <Input id="song" value={song} onChange={(e) => setSong(e.target.value)} placeholder="https://" aria-describedby="song-note" aria-invalid={Boolean(fields.themeSongUrl)} />
      </Field>
      <FormError>{error}</FormError>
      <Button type="submit" disabled={pending}>
        {pending ? "Saving" : "Save profile"}
      </Button>
    </form>
  );
}
