"use client";
import { Clock, MapPin } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "@/components/link";
import { Button } from "@/components/ui/button";
import { agoInDays, isStale, whereLine } from "@/lib/atlas/rules";
import type { Skin } from "@/lib/atlas/skins";
import type { Seen } from "@/lib/atlas/view";
import { MiniMap } from "./mini-map";
import { WhereaboutsDialog } from "./whereabouts";

/** Where somebody was last seen, on their own page. */
export function WhereaboutsSection({ character, seen, skin, canMove }: { character: { id: string; name: string; portraitUrl: string | null }; seen: Seen; skin?: Skin; canMove: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { where, home, map } = seen;
  const gone = where.mode === "UNKNOWN";
  const stale = isStale(where.mode, where.movedAt);
  return (
    <section data-testid="whereabouts">
      <h2 className="mb-3 text-3xl">Whereabouts</h2>
      <div className="overflow-hidden rounded-md bg-card">
        {map && (
          <Link href={`/maps/${map.world.key}?who=${character.id}`} className="block outline-none focus-visible:ring-3 focus-visible:ring-ring/60" aria-label={`See ${character.name} on the Atlas`}>
            <MiniMap world={map.world} geometry={map.geometry} at={map.at} color={map.color} skin={skin} className="rounded-none border-0" />
          </Link>
        )}
        <div className="p-4">
          <p className="leading-snug font-bold">{gone ? "Off the grid" : whereLine(where)}</p>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
            {gone ? (
              "No signal at all."
            ) : (
              <>
                <Clock className="size-3.5" aria-hidden /> {where.mode === "IN_TRANSIT" ? "Left" : stale ? "No signal since" : "There since"} {agoInDays(where.movedAt)}
              </>
            )}
          </p>
          {home && (
            <p className="mt-2 text-sm">
              <span className="text-muted-foreground">Home: </span>
              {home}
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 empty:hidden">
            {canMove && (
              <Button size="sm" variant={gone ? "default" : "outline"} onClick={() => setOpen(true)}>
                <MapPin aria-hidden /> {gone ? "Put them on the map" : "Move"}
              </Button>
            )}
            {map && (
              <Link href={map.place} className="inline-link self-center text-sm font-semibold">
                What else is there
              </Link>
            )}
          </div>
        </div>
      </div>
      <WhereaboutsDialog who={open ? { ...character, where, presence: seen.presence } : null} onClose={() => setOpen(false)} onMoved={() => router.refresh()} />
    </section>
  );
}
