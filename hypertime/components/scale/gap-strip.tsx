import type { GapLog } from "@/lib/scale/gap";
import { gapLine, gapTitle, gapTone } from "@/lib/scale/words";
import { ScaleBars } from "./badge";

/** The last step of working out a hit: how big the two of them are next to each other, and what that did. */
export function GapStrip({ gap, from, to }: { gap: GapLog; from: string; to: string }) {
  const line = gapLine(gap, from, to);
  if (!line) return null;
  const title = gapTitle(gap);
  return (
    <div data-term data-testid="gap" data-tone={gapTone(gap)} className="sc-strip flex flex-wrap items-center gap-x-4 gap-y-1 rounded-r-sm py-2.5 pr-4 pl-3.5">
      <span className="flex items-end gap-2 text-2xl">
        <ScaleBars scale={gap.sizes[0]} />
        <span className="pb-0.5 text-sm text-muted-foreground">to</span>
        <ScaleBars scale={gap.sizes[1]} />
      </span>
      {gap.by !== 1 && <span className="num text-2xl leading-none font-extrabold">× {Number(gap.by.toFixed(2))}</span>}
      <p className="min-w-0 flex-1 basis-56 text-sm leading-snug [overflow-wrap:anywhere]">
        {title && <strong className="mr-1 text-base [font-stretch:84%]">{title}.</strong>}
        {line}
      </p>
    </div>
  );
}
