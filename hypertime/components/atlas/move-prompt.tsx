"use client";
import { MapPin } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { PlaceTag } from "@/lib/atlas/directory";
import { whereLine, type Whereabouts } from "@/lib/atlas/rules";
import { api, useRequest } from "@/lib/client";
import type { Moved } from "./whereabouts";

const key = (threadId: string, characterId: string) => `hyper-stays:${threadId}:${characterId}`;
const stays = (threadId: string, characterId: string) => {
  try {
    return sessionStorage.getItem(key(threadId, characterId)) !== null;
  } catch {
    return false;
  }
};

/** Asks once whether somebody who writes in a scene has moved there. Nobody is ever moved without it. */
export function MovePrompt({ threadId, character, where, place, spot }: { threadId: string; character: { id: string; name: string }; where: Whereabouts; place: PlaceTag; spot: string | null }) {
  const router = useRouter();
  const [done, setDone] = useState(() => stays(threadId, character.id));
  const { run, pending, error } = useRequest();
  if (done) return null;
  const close = () => setDone(true);
  const answer = (path: string, method: "POST" | "PATCH", json: object, said: (moved: Moved) => string) =>
    run(async () => {
      const moved = await api<Moved>(path, { method, json });
      toast.success(said(moved));
      close();
      router.refresh();
    });
  const base = `/api/characters/${character.id}/presence`;
  return (
    <div className="flex gap-3 rounded-md border border-gold/60 bg-gold/10 px-4 py-3" role="group" aria-label={`Where is ${character.name}?`} data-testid="move-prompt">
      <MapPin className="mt-0.5 size-5 shrink-0 text-gold-ink" aria-hidden />
      <div className="min-w-0 flex-1">
        <p>
          This scene is in <b>{place.name}</b>. {character.name} is {where.mode === "UNKNOWN" ? "off the grid" : whereLine(where).replace(/^[A-Z]/, (c) => c.toLowerCase())}. Move them here?
        </p>
        <div className="mt-2.5 flex flex-wrap gap-2">
          <Button type="button" size="sm" disabled={pending} onClick={() => void answer(`${base}/move`, "POST", { regionId: place.id, pinId: spot }, (m) => `${character.name} is in ${m.where.place} now.`)}>
            Move
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              try {
                sessionStorage.setItem(key(threadId, character.id), "1");
              } catch {}
              close();
            }}
          >
            Not now
          </Button>
          <Button type="button" size="sm" variant="ghost" className="h-auto min-h-8 whitespace-normal" disabled={pending} onClick={() => void answer(base, "PATCH", { offersMove: false }, () => `You will not be asked about ${character.name} again. You can turn it back on under “Where is ${character.name}?”.`)}>
            Don’t ask again for {character.name}
          </Button>
        </div>
        {error && (
          <p role="alert" className="mt-2 text-sm font-semibold text-destructive">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
