"use client";
import { X } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import type { Years } from "@/lib/atlas/past";

/** The years of this world from the first to now, with the eras they are in. Letting go goes there. */
export function Scrubber({ years: { eras, last }, year, onYear, onClose }: { years: Years; year: number | null; onYear: (year: number | null) => void; onClose: () => void }) {
  const at = year ?? last;
  const [held, setHeld] = useState<number | null>(null);
  const shown = held ?? at;
  const era = eras.find((e) => e.startYear <= shown && shown <= e.endYear);
  const go = (next: number) => {
    setHeld(next);
    onYear(next >= last ? null : next);
  };
  return (
    <div className="atlas-years" data-off-map>
      <p className="flex items-baseline justify-between gap-3">
        <span className="truncate">
          <b className="num">{shown >= last ? "Now" : `Year ${shown}`}</b>
          {era && shown < last && <span className="text-muted-foreground">, {era.name}</span>}
        </span>
        <Button variant="ghost" size="icon-sm" className="-my-1.5 -mr-1.5" aria-label="Put the years away" onClick={onClose}>
          <X aria-hidden />
        </Button>
      </p>
      <div className="atlas-eras" aria-hidden>
        {eras.map((e) => (
          <span key={e.id} style={{ flexGrow: Math.max(0.5, e.endYear - e.startYear + (e.startYear === 0 ? 0.5 : 1)), background: e.color } as CSSProperties} data-on={e === era || undefined} />
        ))}
      </div>
      <input
        type="range"
        min={0}
        max={last}
        step={1}
        value={shown}
        aria-label="Year"
        aria-valuetext={shown >= last ? "Now" : `Year ${shown}${era ? `, ${era.name}` : ""}`}
        onChange={(e) => go(Number(e.target.value))}
        onPointerUp={() => setHeld(null)}
        onBlur={() => setHeld(null)}
      />
    </div>
  );
}
