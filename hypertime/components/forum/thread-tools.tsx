"use client";
import { Lock, LockOpen, Music2, Pin, PinOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, useRequest } from "@/lib/client";
import { Field, FormError } from "../field";
import { THEME_TRACK_ID, useMusic } from "../providers/music-provider";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "../ui/dialog";
import { Input } from "../ui/input";

export function PlayTheme() {
  const { theme, play } = useMusic();
  if (!theme) return null;
  return (
    <Button variant="outline" onClick={() => play(THEME_TRACK_ID)}>
      <Music2 /> Play the theme
    </Button>
  );
}

export function ThreadTools({ thread, canModerate, canEditTheme }: { thread: { id: string; locked: boolean; pinned: boolean; themeSongUrl: string | null }; canModerate: boolean; canEditTheme: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState(thread.themeSongUrl ?? "");
  const { run, pending, error, fields } = useRequest();
  const patch = (json: object) =>
    run(async () => {
      await api(`/api/threads/${thread.id}`, { method: "PATCH", json });
      setOpen(false);
      router.refresh();
    });

  return (
    <>
      {canEditTheme && (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button variant="outline">
              <Music2 /> {thread.themeSongUrl ? "Change theme song" : "Add a theme song"}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogTitle className="text-2xl">Theme song</DialogTitle>
            <DialogDescription>Plays in the music player while someone reads this thread, if they have thread themes turned on.</DialogDescription>
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                void patch({ themeSongUrl: url });
              }}
            >
              <Field id="theme-url" label="Link to an audio file" hint="An https link that ends in .mp3, .ogg or .m4a. Leave it empty to remove the theme." error={fields.themeSongUrl}>
                <Input id="theme-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" aria-describedby="theme-url-note" />
              </Field>
              <Button type="submit" disabled={pending}>
                Save
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      )}
      {canModerate && (
        <>
          <Button variant="outline" disabled={pending} onClick={() => patch({ pinned: !thread.pinned })}>
            {thread.pinned ? <PinOff /> : <Pin />} {thread.pinned ? "Unpin" : "Pin"}
          </Button>
          <Button variant="outline" disabled={pending} onClick={() => patch({ locked: !thread.locked })}>
            {thread.locked ? <LockOpen /> : <Lock />} {thread.locked ? "Unlock" : "Lock"}
          </Button>
        </>
      )}
      {!open && error && <FormError>{error}</FormError>}
    </>
  );
}
