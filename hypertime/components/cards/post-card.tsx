"use client";
import { useState, type ReactNode } from "react";
import Link from "@/components/link";
import { calledBy, type CardLive, type CardView } from "@/lib/cards/view";
import { FORUM_NPCS } from "@/lib/npcs/limits";
import { isMod } from "@/lib/roles";
import { CleanCard } from "../moderation/clean-card";
import { ProfileSong } from "../profile-song";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "../ui/dialog";
import { useViewer } from "../viewer-context";
import { Card, type CardVariant } from "./card";
import { useCard } from "./cards-context";

/** A character's card next to something they said. Pressing the portrait opens the whole card, and the name goes to their page. */
export function PostCard({ id, variant, className }: { id: string; variant: CardVariant; className?: string }) {
  const { view, live } = useCard(id);
  if (!view) return null;
  return (
    <Card
      view={view}
      variant={variant}
      // Every post by somebody in a fight would otherwise show the same two bars.
      live={variant === "full" ? live : null}
      className={className}
      linkPortrait={(portrait) => (
        <BigCard view={view} live={live}>
          {portrait}
        </BigCard>
      )}
      linkName={(name) => <Link href={`/characters/${id}`}>{name}</Link>}
    />
  );
}

/** The card at full size, with everything the small ones leave out. */
export function BigCard({ view, live = null, children }: { view: CardView; live?: CardLive | null; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const staff = isMod(useViewer());
  const name = calledBy(view);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button type="button" aria-label={`Open ${name}’s card`} className="outline-none focus-visible:ring-4 focus-visible:ring-ring">
          {children}
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[94dvh] max-w-md overflow-y-auto">
        <DialogTitle className="pr-8 text-2xl [overflow-wrap:anywhere]">{name}</DialogTitle>
        <DialogDescription>{view.cast === "forum" ? `One of the forum’s NPCs. ${FORUM_NPCS}` : view.cast ? `An NPC of ${view.player}` : `Played by ${view.player}`}</DialogDescription>
        <div className="mx-auto w-full max-w-80">
          <Card view={view} live={live} px={320} />
        </div>
        {view.design.song && <ProfileSong src={view.design.song} username={name} />}
        {staff && <CleanCard view={view} />}
        <Button asChild variant="outline">
          <Link href={`/characters/${view.id}`}>Read the whole sheet</Link>
        </Button>
      </DialogContent>
    </Dialog>
  );
}
