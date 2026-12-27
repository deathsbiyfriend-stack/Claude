"use client";
import { ALargeSmall, AlignCenter, AlignJustify, AlignLeft, AlignRight, Type } from "lucide-react";
import { createContext, use, useEffect, useRef, useState, type ComponentProps, type ReactNode, type RefObject } from "react";
import { api, errorMessage } from "@/lib/client";
import type { FontShelf } from "@/lib/font-shop";
import { fontItem, fontOf, type FontKey } from "@/lib/fonts";
import { ALIGNMENTS, SIZES, type Alignment, type SizeKey } from "@/lib/ink";
import { cn } from "@/lib/utils";
import { BuyButton } from "../shop/buy-button";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { useViewer } from "../viewer-context";

export const toolStyle = "flex size-10 shrink-0 items-center justify-center rounded-sm outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60 disabled:opacity-50 sm:size-9 [&_svg]:size-4.5";
const row = "flex min-h-11 w-full items-center rounded-sm px-3 text-start leading-tight outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60";

/** Closes the menu it is in, and then does something to the writing. */
const Choose = createContext<(then: () => void) => void>((then) => then());
export const useChoose = () => use(Choose);

/** A button over the writing box that opens a small menu. Choosing something goes back to the writing, not to the button. */
export function Menu({ label, icon, box, className, children }: { label: string; icon: ReactNode; box: RefObject<HTMLTextAreaElement | null>; className?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  // Done once the menu has let go of the page. Before that it takes the cursor back, and the words would land in the wrong place.
  const chosen = useRef<(() => void) | null>(null);
  const choose = (then: () => void) => {
    chosen.current = then;
    setOpen(false);
  };
  return (
    // Modal, or the list cannot be scrolled while the box is in a dialog.
    <Popover modal open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" title={label} aria-label={label} className={toolStyle}>
          {icon}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className={cn("text-base", className)}
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          box.current?.focus();
          chosen.current?.();
          chosen.current = null;
        }}
      >
        <Choose value={choose}>{children}</Choose>
      </PopoverContent>
    </Popover>
  );
}

function Choice({ className, onPick, ...props }: ComponentProps<"button"> & { onPick: () => void }) {
  const choose = useChoose();
  return <button type="button" className={cn(row, className)} onClick={() => choose(onPick)} {...props} />;
}

const SIDES: Record<Alignment, ReactNode> = { left: <AlignLeft />, center: <AlignCenter />, right: <AlignRight />, justify: <AlignJustify /> };

export function AlignTool({ box, onPick }: { box: RefObject<HTMLTextAreaElement | null>; onPick: (side: Alignment) => void }) {
  return (
    <Menu label="Line up" icon={<AlignCenter />} box={box} className="w-56 gap-0.5 p-1.5">
      {(Object.entries(ALIGNMENTS) as [Alignment, string][]).map(([side, name]) => (
        <Choice key={side} className="gap-3 font-semibold [&_svg]:size-5" onPick={() => onPick(side)}>
          {SIDES[side]} {name}
        </Choice>
      ))}
    </Menu>
  );
}

export function SizeTool({ box, onPick }: { box: RefObject<HTMLTextAreaElement | null>; onPick: (size: SizeKey | null) => void }) {
  return (
    <Menu label="Text size" icon={<ALargeSmall />} box={box} className="w-60 gap-0.5 p-1.5">
      {(Object.entries(SIZES) as [SizeKey, (typeof SIZES)[SizeKey]][]).map(([size, { name, em }]) => (
        <Choice key={size} className="font-prose" style={{ fontSize: `${em}rem` }} onPick={() => onPick(size)}>
          {name}
        </Choice>
      ))}
      <Choice className="text-muted-foreground" onPick={() => onPick(null)}>
        Back to normal
      </Choice>
    </Menu>
  );
}

/** Kept between openings, so the menu is there at once the second time. */
let shelf: FontShelf | null = null;
const remember = (next: FontShelf) => (shelf = next);

export function FontTool({ box, onPick }: { box: RefObject<HTMLTextAreaElement | null>; onPick: (font: FontKey | null) => void }) {
  return (
    <Menu label="Font" icon={<Type />} box={box} className="max-h-[min(28rem,var(--radix-popover-content-available-height))] w-72 gap-0 overflow-y-auto overscroll-contain p-1.5">
      <FontList onPick={onPick} />
    </Menu>
  );
}

function FontList({ onPick }: { onPick: (font: FontKey | null) => void }) {
  const viewer = useViewer();
  const [have, setHave] = useState(shelf);
  const [error, setError] = useState<string | null>(null);
  const keep = (next: FontShelf) => setHave(remember(next));
  useEffect(() => {
    let gone = false;
    api<FontShelf>("/api/fonts").then(
      (next) => gone || setHave(remember(next)),
      (e) => gone || setError(errorMessage(e)),
    );
    return () => void (gone = true);
  }, []);
  if (!have) return <p className="p-3 text-muted-foreground">{error ?? "Getting your fonts"}</p>;
  // A row that has not been scrolled to is left out of the drawing, and its font stays on the server.
  const lazy = "[contain-intrinsic-size:auto_2.75rem] [content-visibility:auto]";
  return (
    <>
      <Choice className="text-muted-foreground" onPick={() => onPick(null)}>
        Back to normal
      </Choice>
      <ul>
        {have.mine.map((key) => (
          <li key={key} className={lazy}>
            <Choice className="py-1" onPick={() => onPick(key)}>
              <FontName font={key} />
            </Choice>
          </li>
        ))}
      </ul>
      {have.sale.length > 0 && (
        <>
          <p className="border-t px-3 pt-3 pb-1.5 font-bold">In the shop</p>
          <ul data-testid="fonts-for-sale">
            {have.sale.map(({ key, id, cost }) => (
              <li key={key} className={cn(lazy, "flex min-h-12 items-center justify-between gap-3 px-3 py-1")}>
                <FontName font={key} className="min-w-0 [overflow-wrap:anywhere]" />
                <BuyButton item={{ id, name: fontItem(fontOf(key)!), cost }} coins={viewer?.coins ?? 0} className="h-9 min-w-22 shrink-0 px-3" onBought={() => keep({ mine: [...have.mine, key], sale: have.sale.filter((f) => f.key !== key) })} />
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

/** A font's name, written in that font. */
export function FontName({ font, className, children }: { font: FontKey; className?: string; children?: ReactNode }) {
  const { css, scale = 1, name } = fontOf(font)!;
  return (
    <span className={cn("leading-tight", className)} style={{ fontFamily: css, fontSize: `${(1.12 * scale).toFixed(2)}em` }}>
      {children ?? name}
    </span>
  );
}
