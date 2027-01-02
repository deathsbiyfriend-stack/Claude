import { MapPin } from "lucide-react";
import Link from "@/components/link";
import type { PlaceTag } from "@/lib/atlas/directory";
import { cn } from "@/lib/utils";

/** Where something is set, and the way to its page. */
export function PlaceLine({ place, className }: { place: Pick<PlaceTag, "name" | "href">; className?: string }) {
  return (
    <Link href={place.href} className={cn("inline-flex min-w-0 items-center gap-1.5 hover:underline", className)} data-testid="place-line">
      <MapPin className="size-4 shrink-0" aria-hidden />
      <span className="min-w-0 [overflow-wrap:anywhere]">{place.name}</span>
    </Link>
  );
}
