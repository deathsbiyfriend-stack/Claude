"use client";
import { motion, type PanInfo } from "framer-motion";
import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useOptimistic, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/client";
import { cn } from "@/lib/utils";
import { CosmeticPreview, Figure, toLoadout, type Slot } from "../cosmetics";
import { Button } from "../ui/button";

export type Wearable = { id: string; name: string; type: Slot; design: Record<string, string> };
const SLOTS: { type: Slot; label: string }[] = [
  { type: "OUTFIT", label: "Outfit" },
  { type: "EMBLEM", label: "Emblem" },
  { type: "WEAPON", label: "Weapon" },
];
type Equipped = Partial<Record<Slot, Wearable>>;

/**
 * Drag an item onto its slot, or press it. `onChange` is for the creation form, which has nothing
 * saved yet; without it every change is saved straight away.
 */
export function LoadoutEditor({ characterId, owned, initial, onChange }: { characterId?: string; owned: Wearable[]; initial: Equipped; onChange?: (ids: string[]) => void }) {
  const router = useRouter();
  const [saved, setSaved] = useState(initial);
  const [equipped, setOptimistic] = useOptimistic(saved);
  const [, startTransition] = useTransition();
  const [dragging, setDragging] = useState<Wearable | null>(null);
  const [over, setOver] = useState<Slot | null>(null);
  const slots = useRef<Partial<Record<Slot, HTMLDivElement | null>>>({});
  const moved = useRef(false);

  const change = (item: Wearable, on: boolean) => {
    const next: Equipped = { ...equipped, [item.type]: on ? item : undefined };
    if (onChange) {
      setSaved(next);
      onChange(Object.values(next).flatMap((w) => (w ? [w.id] : [])));
      return;
    }
    startTransition(async () => {
      setOptimistic(next);
      try {
        await api(`/api/characters/${characterId}/loadout`, { json: { itemId: item.id, equipped: on } });
        setSaved(next);
        router.refresh();
      } catch (e) {
        toast.error(errorMessage(e));
      }
    });
  };

  const slotAt = (info: PanInfo): Slot | null => {
    const x = info.point.x - window.scrollX;
    const y = info.point.y - window.scrollY;
    for (const { type } of SLOTS) {
      const box = slots.current[type]?.getBoundingClientRect();
      if (box && x >= box.left && x <= box.right && y >= box.top && y <= box.bottom) return type;
    }
    return null;
  };

  const loadout = toLoadout(Object.values(equipped).flatMap((w) => (w ? [{ type: w.type, item: { design: w.design } }] : [])));

  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-[11rem_minmax(0,1fr)]">
      <div className="h-64 overflow-hidden rounded-md bg-well sm:h-full sm:min-h-72">
        <Figure loadout={loadout} className="[&]:object-contain" />
      </div>
      <div className="min-w-0 space-y-5">
        <div className="grid grid-cols-3 gap-2.5">
          {SLOTS.map(({ type, label }) => {
            const item = equipped[type];
            const wanted = dragging?.type === type;
            return (
              <div
                key={type}
                ref={(el) => void (slots.current[type] = el)}
                className={cn(
                  "relative flex aspect-square flex-col items-center justify-center overflow-hidden rounded-md border-2 p-2 text-center transition-colors",
                  item ? "border-solid border-input bg-well" : "border-dashed border-input",
                  wanted && "border-gold",
                  wanted && over === type && "bg-gold/20",
                )}
              >
                {item ? (
                  <>
                    <CosmeticPreview type={type} design={item.design} className={type === "EMBLEM" ? "size-1/2" : "h-3/5 w-auto"} />
                    <span className="mt-1.5 line-clamp-1 text-sm font-semibold">{item.name}</span>
                    <Button type="button" variant="ghost" size="icon-xs" className="absolute top-1 right-1" onClick={() => change(item, false)} aria-label={`Take off ${item.name}`}>
                      <X />
                    </Button>
                  </>
                ) : (
                  <span className="text-sm text-muted-foreground">{label}</span>
                )}
              </div>
            );
          })}
        </div>

        <div>
          <h3 className="text-lg">Your inventory</h3>
          {owned.length === 0 ? (
            <p className="mt-1 text-muted-foreground">
              No outfits, emblems or weapons yet.{" "}
              <a className="inline-link" href="/shop">
                See the shop
              </a>
            </p>
          ) : (
            <>
              <p className="mb-3 text-sm text-muted-foreground">Drag an item onto its slot, or press it to put it on.</p>
              <ul className="flex flex-wrap gap-2">
                {owned.map((item) => {
                  const on = equipped[item.type]?.id === item.id;
                  return (
                    <li key={item.id}>
                      <motion.button
                        type="button"
                        drag
                        dragSnapToOrigin
                        dragElastic={1}
                        dragMomentum={false}
                        whileDrag={{ scale: 1.08, zIndex: 40, cursor: "grabbing" }}
                        aria-pressed={on}
                        onDragStart={() => {
                          moved.current = true;
                          setDragging(item);
                        }}
                        onDrag={(_, info) => setOver(slotAt(info))}
                        onDragEnd={(_, info) => {
                          if (slotAt(info) === item.type && !on) change(item, true);
                          setDragging(null);
                          setOver(null);
                          // The browser still fires a click after a drag. Swallow that one.
                          setTimeout(() => (moved.current = false), 0);
                        }}
                        onClick={() => !moved.current && change(item, !on)}
                        className={cn(
                          "relative flex cursor-grab touch-none items-center gap-2.5 rounded-md border border-input bg-card py-1.5 pr-3.5 pl-2 font-semibold outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60",
                          on && "border-gold shadow-[inset_0_0_0_1px_var(--gold)]",
                        )}
                      >
                        <CosmeticPreview type={item.type} design={item.design} className="pointer-events-none h-9 w-9" />
                        {item.name}
                      </motion.button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
