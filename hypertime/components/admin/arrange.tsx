"use client";
import { ArrowDown, ArrowUp } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { Button } from "../ui/button";

export type Way = -1 | 1;

/** Up and down for one line of a list. `id` is the `data-glide` of that line. */
export function MoveButtons({ id, name, first, last, onMove, className }: { id: string; name: string; first: boolean; last: boolean; onMove: (by: Way) => void; className?: string }) {
  return (
    <span className={cn("flex shrink-0 gap-1", className)}>
      <Button type="button" variant="outline" size="icon-sm" data-move={`-1 ${id}`} aria-label={`Move ${name} up`} disabled={first} onClick={() => onMove(-1)}>
        <ArrowUp />
      </Button>
      <Button type="button" variant="outline" size="icon-sm" data-move={`1 ${id}`} aria-label={`Move ${name} down`} disabled={last} onClick={() => onMove(1)}>
        <ArrowDown />
      </Button>
    </span>
  );
}

const topOf = (el: Element) => el.getBoundingClientRect().top;

/**
 * Makes a list with MoveButtons easy to follow. Whatever was moved stays under the finger, so the same button can be
 * pressed again, and everything else slides past it. Lines are marked with `data-glide`, and can sit inside each other.
 * Call the returned function right before the order changes.
 */
export function useGlide<T extends HTMLElement>() {
  const list = useRef<T>(null);
  const was = useRef<{ id: string; by: Way; tops: Map<Element, number> } | null>(null);
  const lines = () => {
    const main = list.current?.closest("main");
    return [...(main ? [main as HTMLElement] : []), ...(list.current?.querySelectorAll<HTMLElement>("[data-glide]") ?? [])];
  };

  useLayoutEffect(() => {
    const before = was.current;
    if (!before) return;
    was.current = null;
    const all = lines();
    for (const el of all) el.style.transition = el.style.transform = "";
    const moved = all.find((el) => el.dataset.glide === before.id);
    if (moved) window.scrollBy({ top: topOf(moved) - (before.tops.get(moved) ?? topOf(moved)), behavior: "instant" });
    // How far each of them jumped. What is inside another one already comes along with it.
    const jumped = new Map<Element, number>(all.map((el) => [el, (before.tops.get(el) ?? topOf(el)) - topOf(el)]));
    const slides = all.flatMap((el) => {
      const outer = el.parentElement?.closest("[data-glide], main");
      const by = jumped.get(el)! - ((outer && jumped.get(outer)) || 0);
      return Math.abs(by) < 1 ? [] : [{ el, by }];
    });
    for (const { el, by } of slides) {
      el.style.transition = "none";
      el.style.transform = `translateY(${by}px)`;
    }
    void list.current?.offsetHeight;
    for (const { el } of slides) {
      el.style.transition = "transform 220ms cubic-bezier(0.2, 0.7, 0.2, 1)";
      el.style.transform = "";
    }
    // Moving a button in the page takes the focus away from it. At the end of the list, the other arrow gets it.
    const arrow = (by: number) => list.current?.querySelector<HTMLButtonElement>(`[data-move=${CSS.escape(`${by} ${before.id}`)}]:enabled`);
    (arrow(before.by) ?? arrow(-before.by))?.focus({ preventScroll: true });
  });

  const moving = (id: string, by: Way) => {
    was.current = { id, by, tops: new Map(lines().map((el) => [el, topOf(el)])) };
  };
  return [list, moving] as const;
}
