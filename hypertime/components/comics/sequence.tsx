"use client";
import { Reorder, useDragControls } from "framer-motion";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** A list in an order that can be changed, with the arrows or by dragging it by its grip. */
export function Sequence<T extends { id: string }>({ items, onChange, onDrop, name, children, className }: { items: T[]; onChange: (items: T[]) => void; /** After a row was let go, or an arrow was pressed. */ onDrop?: (items: T[]) => void; name: (item: T) => string; children: (item: T, at: number) => ReactNode; className?: string }) {
  const move = (from: number, to: number) => {
    const next = [...items];
    next.splice(to, 0, ...next.splice(from, 1));
    onChange(next);
    onDrop?.(next);
  };
  return (
    <Reorder.Group axis="y" values={items.map((i) => i.id)} onReorder={(ids: string[]) => onChange(ids.map((id) => items.find((i) => i.id === id)!))} className={cn("space-y-2", className)} as="ol">
      {items.map((item, at) => (
        <Row key={item.id} id={item.id} name={name(item)} first={at === 0} last={at === items.length - 1} up={() => move(at, at - 1)} down={() => move(at, at + 1)} onDrop={() => onDrop?.(items)}>
          {children(item, at)}
        </Row>
      ))}
    </Reorder.Group>
  );
}

function Row({ id, name, first, last, up, down, onDrop, children }: { id: string; name: string; first: boolean; last: boolean; up: () => void; down: () => void; onDrop: () => void; children: ReactNode }) {
  const controls = useDragControls();
  return (
    <Reorder.Item value={id} dragListener={false} dragControls={controls} onDragEnd={onDrop} className="relative flex items-stretch gap-1 rounded-md bg-card" data-testid="row">
      <button type="button" tabIndex={-1} aria-hidden onPointerDown={(e) => controls.start(e)} className="grid w-8 shrink-0 cursor-grab touch-none place-items-center text-muted-foreground active:cursor-grabbing">
        <GripVertical className="size-5" />
      </button>
      <div className="min-w-0 flex-1 self-center py-3">{children}</div>
      <div className="flex shrink-0 flex-col justify-center gap-0.5 pr-1.5">
        <Button type="button" variant="ghost" size="icon-sm" disabled={first} onClick={up} aria-label={`Move ${name} up`}>
          <ArrowUp />
        </Button>
        <Button type="button" variant="ghost" size="icon-sm" disabled={last} onClick={down} aria-label={`Move ${name} down`}>
          <ArrowDown />
        </Button>
      </div>
    </Reorder.Item>
  );
}
