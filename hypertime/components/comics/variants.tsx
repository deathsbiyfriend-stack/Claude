"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { finishOf } from "@/lib/comics/finishes";
import { VARIANTS } from "@/lib/comics/kinds";
import type { RunView } from "@/lib/comics/read";
import { ComicCover } from "./cover";
import { cn } from "@/lib/utils";

type Print = { id: string; type: keyof typeof VARIANTS; label: string | null; by: string; finish: RunView["variants"][number]["finish"]; cover: RunView["variants"][number]["cover"] };

/** Tilts a cover towards the pointer, and moves the light over its foil. */
function Tilt({ children, className }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const move = (e: PointerEvent) => {
    const box = ref.current!.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width;
    const y = (e.clientY - box.top) / box.height;
    ref.current!.style.cssText = `--rx:${((0.5 - y) * 14).toFixed(1)}deg;--ry:${((x - 0.5) * 18).toFixed(1)}deg`;
    ref.current!.querySelector<HTMLElement>(".cx-print")?.style.setProperty("--shine-x", `${(x * 100).toFixed(0)}%`);
    ref.current!.querySelector<HTMLElement>(".cx-print")?.style.setProperty("--shine-y", `${(y * 100).toFixed(0)}%`);
  };
  return (
    <span ref={ref} onPointerMove={move} onPointerLeave={() => ref.current!.removeAttribute("style")} className={cn("cx-tilt", className)}>
      {children}
    </span>
  );
}

/** Every cover of a comic, to flip through. The back of each one says who made it. */
export function Variants({ title, main, variants, owner }: { title: string; main: RunView["cover"]; variants: RunView["variants"]; owner: string }) {
  const prints: Print[] = [...(main ? [{ id: "main", type: "MAIN" as const, label: null, by: owner, finish: null, cover: main }] : []), ...variants];
  const [at, setAt] = useState<number | null>(null);
  const [back, setBack] = useState(false);
  const p = at === null ? null : prints[at];
  const go = (by: number) => {
    setBack(false);
    setAt((n) => (n! + by + prints.length) % prints.length);
  };
  return (
    <>
      <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6" data-testid="variants">
        {prints.map((v, i) => (
          <li key={v.id}>
            <button type="button" onClick={() => (setAt(i), setBack(false))} className="group block w-full rounded-sm text-left outline-none focus-visible:ring-4 focus-visible:ring-ring">
              <span className="block overflow-hidden shadow-lg transition-transform group-hover:-translate-y-1">
                <ComicCover cover={v.cover} title={title} finish={v.finish} sizes="(min-width: 1024px) 190px, 33vw" />
              </span>
              <span className="mt-2 block leading-tight font-bold">{VARIANTS[v.type].name}</span>
              {v.label && <span className="block text-sm text-muted-foreground [overflow-wrap:anywhere]">{v.label}</span>}
            </button>
          </li>
        ))}
      </ul>
      <Dialog open={p !== null} onOpenChange={(open) => !open && setAt(null)}>
        <DialogContent
          className="max-h-[96dvh] w-fit max-w-[96vw] justify-items-center overflow-y-auto sm:max-w-[96vw]"
          onKeyDown={(e) => {
            if (prints.length > 1 && (e.key === "ArrowRight" || e.key === "ArrowLeft")) go(e.key === "ArrowRight" ? 1 : -1);
          }}
        >
          {p && (
            <>
              <DialogTitle className="px-8 text-center text-2xl">{p.label ?? VARIANTS[p.type].name}</DialogTitle>
              <DialogDescription className="sr-only">
                {title}. {VARIANTS[p.type].name}
                {p.finish && `, ${finishOf(p.finish)?.name}`}. By {p.by}.
              </DialogDescription>
              <Tilt className="w-[min(78vw,calc((96dvh-13rem)/1.5),26rem)]">
                <span className="cx-flip" data-back={back || undefined}>
                  <ComicCover key={p.id} cover={p.cover} title={title} finish={p.finish} sizes="420px" />
                  <span className="cx-flip-back" aria-hidden={!back} style={{ backgroundImage: p.cover.blur ? `url("${p.cover.blur}")` : undefined } as CSSProperties}>
                    <b>{title}</b>
                    <span>{VARIANTS[p.type].name}</span>
                    {p.finish && <span>{finishOf(p.finish)?.name}</span>}
                    <span>Cover by {p.by}</span>
                    <i>Σ</i>
                  </span>
                </span>
              </Tilt>
              <div className="flex items-center gap-2">
                {prints.length > 1 && (
                  <Button variant="outline" size="icon" onClick={() => go(-1)} aria-label="The cover before this one">
                    <ChevronLeft />
                  </Button>
                )}
                <Button variant="outline" onClick={() => setBack((b) => !b)} aria-pressed={back}>
                  {back ? "See the front" : "Turn it over"}
                </Button>
                {prints.length > 1 && (
                  <Button variant="outline" size="icon" onClick={() => go(1)} aria-label="The next cover">
                    <ChevronRight />
                  </Button>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
