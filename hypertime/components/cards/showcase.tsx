"use client";
import { useState } from "react";
import type { CardUse, CardView } from "@/lib/cards/view";
import { isMod } from "@/lib/roles";
import { CleanCard } from "../moderation/clean-card";
import { ProfileSong } from "../profile-song";
import { Button } from "../ui/button";
import { useViewer } from "../viewer-context";
import { Card } from "./card";

/** The card at its largest, on the character's own page, with every look their player made. */
export function Showcase({ looks }: { looks: { use: CardUse; view: CardView }[] }) {
  const viewer = useViewer();
  const [shown, setShown] = useState(0);
  const { view } = looks[shown] ?? looks[0];
  return (
    <div className="mx-auto w-full max-w-90 space-y-3">
      <Card key={view.look?.id} view={view} px={360} preload />
      {looks.length > 1 && (
        <div role="group" aria-label="Looks" className="flex flex-wrap gap-1.5">
          {looks.map((l, i) => (
            <Button key={l.view.look!.id} type="button" size="sm" variant={i === shown ? "default" : "outline"} aria-pressed={i === shown} onClick={() => setShown(i)}>
              {l.view.look!.name}
            </Button>
          ))}
        </div>
      )}
      {view.design.song && <ProfileSong src={view.design.song} username={view.alias || view.name} />}
      {isMod(viewer) && <CleanCard key={`staff-${view.look?.id}`} view={view} />}
    </div>
  );
}
