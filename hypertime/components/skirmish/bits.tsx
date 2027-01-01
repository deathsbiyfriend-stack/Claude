import type { CSSProperties, ReactNode } from "react";
import type { SideKey } from "@/lib/skirmish/engine";
import { cn } from "@/lib/utils";
import { Portrait } from "../avatar";

/** Pieces every page about skirmishes shares. */
export type FaceOf = { id: string; name: string; portraitUrl: string | null; /** Lying down, or gone. */ off?: boolean };
export type SideView = { name: string; people: FaceOf[]; /** Places nobody has taken yet. */ free?: number; /** What they have left of their HP, between 0 and 1. */ health?: number | null; note?: ReactNode };

export const SkirmishTag = ({ className, children = "Skirmish" }: { className?: string; children?: ReactNode }) => <span className={cn("inline-flex h-6 w-fit items-center rounded-sm bg-[#ffc629] px-2 text-[0.8125rem] font-extrabold whitespace-nowrap text-[#10153a]", className)}>{children}</span>;

function Half({ side, of, big }: { side: SideKey; of: SideView; big?: boolean }) {
  return (
    <div data-side={side} className="min-w-0 space-y-2.5">
      {/* As big as its longest word has room for, so that no name is broken in the middle. */}
      <p className={cn("sk-name display", big ? "[--most:1.9rem] sm:[--most:3rem]" : "[--most:1.5rem] sm:[--most:1.9rem]")} style={{ "--longest": Math.max(...of.name.split(/\s+/).map((w) => w.length)) } as CSSProperties}>
        {of.name}
      </p>
      {of.health !== undefined && of.health !== null && (
        <div className="sk-bar" data-low={of.health < 0.3 || undefined} role="meter" aria-label={`What ${of.name} have left of their HP, in percent`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(of.health * 100)}>
          <i data-ghost style={{ "--at": of.health } as CSSProperties} />
          <i data-now style={{ "--at": of.health } as CSSProperties} />
        </div>
      )}
      <ul className="flex gap-1 sm:gap-1.5">
        {of.people.map((p) => (
          <li key={p.id} title={p.name} className={cn("min-w-0 flex-1", big ? "max-w-10 sm:max-w-14" : "max-w-9")}>
            <Portrait src={p.portraitUrl} name={p.name} className={cn("w-full", p.off && "opacity-60 grayscale")} sizes={big ? "56px" : "36px"} />
          </li>
        ))}
        {Array.from({ length: of.free ?? 0 }, (_, i) => (
          <li key={i} className={cn("aspect-[4/5] min-w-0 flex-1 rounded-sm border-2 border-dashed border-input", big ? "max-w-10 sm:max-w-14" : "max-w-9")} aria-hidden />
        ))}
      </ul>
      {of.note && <div className="text-sm text-white/85">{of.note}</div>}
    </div>
  );
}

/** Both sides on one cover, with a bolt of lightning between them. */
export function Versus({ A, B, top, won, big, className, children }: { A: SideView; B: SideView; /** Above the two sides, across the middle. */ top?: ReactNode; won?: SideKey | null; big?: boolean; className?: string; children?: ReactNode }) {
  return (
    <div className={cn("sk-cover dark", big ? "px-4 py-6 sm:px-8 sm:py-8" : "px-4 py-5 sm:px-5", className)} data-won={won ?? undefined}>
      {top}
      <div className="sk-sides">
        <Half side="A" of={A} big={big} />
        <span className="sk-vs display text-2xl" aria-label="against">
          VS
        </span>
        <Half side="B" of={B} big={big} />
      </div>
      {children}
    </div>
  );
}
