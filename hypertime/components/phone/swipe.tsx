"use client";
import { X } from "lucide-react";
import { useRef, type PointerEvent as Point, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { usePhone } from "./use-phone";

type Grip = { id: number; x: number; y: number; /** Where the finger was lately, which says how fast it is going. */ trail: { x: number; at: number }[]; /** It is going sideways, so the list under it stays still. */ sure: boolean };

/** The last tenth of a second, and the spot right before it: a slow phone may not report more than two in that time. */
const recent = ({ trail }: Grip, now: number) => trail.filter((_, i) => now - (trail[i + 1]?.at ?? now) < 100);

/**
 * Something a finger can throw off the screen, to either side. A mouse, a keyboard and a screen reader get a cross
 * instead. `onGone` comes once it is out of sight, and may leave it where it is if something new came in meanwhile.
 */
export function Swipe({ onGone, label, className, children }: { onGone: () => void; /** For the cross: "Clear the chat with Tim". */ label: string; className?: string; children: ReactNode }) {
  const { calm } = usePhone();
  const room = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const grip = useRef<Grip | null>(null);
  const moved = useRef(false);
  const going = useRef(false);

  const hold = (dx: number) => {
    const el = card.current;
    if (!el) return;
    el.style.transform = dx ? `translateX(${dx}px)` : "";
    el.style.opacity = dx ? String(Math.max(0.15, 1 - Math.abs(dx) / el.offsetWidth)) : "";
  };
  async function leave(side: 1 | -1) {
    const [outer, el] = [room.current, card.current];
    if (going.current || !outer || !el) return;
    going.current = true;
    const moves: Animation[] = [];
    if (!calm) {
      moves.push(el.animate({ transform: `translateX(${side * (el.offsetWidth + 40)}px)`, opacity: 0 }, { duration: 170, easing: "ease-out", fill: "forwards" }));
      await moves[0].finished.catch(() => undefined);
      moves.push(outer.animate({ height: [`${outer.offsetHeight}px`, "0px"], paddingBottom: [getComputedStyle(outer).paddingBottom, "0px"] }, { duration: 150, easing: "ease-in-out", fill: "forwards" }));
      await moves[1].finished.catch(() => undefined);
    }
    onGone();
    // If it is still wanted, it is back in its place before anybody sees the difference.
    for (const m of moves) m.cancel();
    hold(0);
    going.current = false;
  }
  function settle() {
    const el = card.current;
    if (el && !calm) el.animate([{ transform: el.style.transform || "none", opacity: el.style.opacity || "1" }, { transform: "none", opacity: 1 }], { duration: 220, easing: "cubic-bezier(0.2, 0.9, 0.3, 1.2)" });
    hold(0);
  }
  const drop = (e: Point) => {
    const g = grip.current;
    grip.current = null;
    if (!g?.sure || going.current) return;
    const dx = e.clientX - g.x;
    const [first, second = first] = recent(g, e.timeStamp);
    /** In pixels a millisecond, and below zero if it is on its way back. */
    const pace = (from: { x: number; at: number }) => ((e.clientX - from.x) / Math.max(16, e.timeStamp - from.at)) * Math.sign(dx);
    const flung = Math.abs(dx) > 24 && Math.max(pace(first), pace(second)) > 0.2;
    const far = Math.abs(dx) > card.current!.offsetWidth / 3 && pace(first) > -0.2;
    if (e.type === "pointerup" && (flung || far)) void leave(dx > 0 ? 1 : -1);
    else settle();
  };
  return (
    <div ref={room} className={cn("ph-swipe", className)}>
      <div
        ref={card}
        className="ph-swipe-card"
        onDragStart={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          moved.current = false;
          if (e.pointerType === "mouse" || !e.isPrimary || going.current) return;
          grip.current = { id: e.pointerId, x: e.clientX, y: e.clientY, trail: [{ x: e.clientX, at: e.timeStamp }], sure: false };
        }}
        onPointerMove={(e) => {
          const g = grip.current;
          if (!g || g.id !== e.pointerId) return;
          const [dx, dy] = [e.clientX - g.x, e.clientY - g.y];
          if (!g.sure) {
            if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
            g.sure = moved.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
          }
          g.trail = [...recent(g, e.timeStamp), { x: e.clientX, at: e.timeStamp }];
          hold(dx);
        }}
        onPointerUp={drop}
        onPointerCancel={drop}
        // A finger that threw a card away did not mean to open it.
        onClickCapture={(e) => moved.current && (e.preventDefault(), e.stopPropagation())}
      >
        {children}
        <button type="button" className="ph-swipe-x" onClick={() => void leave(1)} aria-label={label}>
          <X className="size-[1em]" strokeWidth={3} />
        </button>
      </div>
    </div>
  );
}
