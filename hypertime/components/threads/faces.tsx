import { cn } from "@/lib/utils";
import { Portrait } from "../avatar";

/** The cast of a scene as small faces in a row. Their names are next to it, so a screen reader can skip them. */
export function Faces({ cast, most = 4, className }: { cast: { characterId: string; name: string; portraitUrl: string | null }[]; most?: number; className?: string }) {
  const shown = cast.length > most ? cast.slice(0, most - 1) : cast;
  return (
    <span className={cn("flex shrink-0", className)} aria-hidden>
      {shown.map((c) => (
        <span key={c.characterId} className="relative -mr-2.5 rounded-sm border-2 border-card last:mr-0" title={c.name}>
          <Portrait src={c.portraitUrl} name={c.name} className="w-9" sizes="36px" />
        </span>
      ))}
      {cast.length > shown.length && <span className="num relative flex w-10 items-center justify-center rounded-sm border-2 border-card bg-secondary text-sm font-extrabold">+{cast.length - shown.length}</span>}
    </span>
  );
}
