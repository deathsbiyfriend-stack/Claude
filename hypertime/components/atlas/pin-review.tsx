import type { WaitingPin } from "@/lib/atlas/pins";
import { PIN_ICONS, type PinIcon as PinKey } from "@/lib/atlas/icons";
import { MiniMap } from "./mini-map";
import { PinIcon } from "./pin-icon";

/** An address somebody wants on the map, and the spot they chose for it. */
export function PinReview({ pin }: { pin: WaitingPin }) {
  return (
    <div className="space-y-5" data-testid="pin-review">
      <div className="flex items-start gap-4">
        <span className="grid size-13 shrink-0 place-items-center rounded-md text-[#0b1220]" style={{ background: pin.color ?? "#ffc629" }}>
          <PinIcon icon={pin.icon} className="size-7" />
        </span>
        <div className="min-w-0">
          <h2 className="display text-4xl [overflow-wrap:anywhere]">{pin.name}</h2>
          <p className="mt-1 text-muted-foreground">{[PIN_ICONS[pin.icon as PinKey], pin.place ?? pin.world.name].filter(Boolean).join(", ")}</p>
        </div>
      </div>
      <MiniMap world={pin.world} at={pin.at} icon={pin.icon} color={pin.color ?? undefined} reach={0.5} className="h-72" />
      {pin.about ? <p className="max-w-[65ch] font-prose text-lg leading-relaxed [overflow-wrap:anywhere] whitespace-pre-line">{pin.about}</p> : <p className="text-muted-foreground">They wrote nothing about it.</p>}
      {pin.comment && (
        <div className="rounded-md border border-gold/60 bg-gold/10 px-4 py-3">
          <p className="font-bold">It was sent back before, with this</p>
          <p className="mt-0.5 whitespace-pre-line">{pin.comment}</p>
        </div>
      )}
    </div>
  );
}
