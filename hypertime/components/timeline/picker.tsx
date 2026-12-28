"use client";
import { Check, ChevronDown } from "lucide-react";
import { useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type Choice = { value: string; label: string; note?: string; mark?: ReactNode };

/** Finds words anywhere in a name, whatever the capitals. */
const finds = (c: Choice, typed: string) => typed.toLowerCase().split(/\s+/).every((word) => `${c.label} ${c.note ?? ""}`.toLowerCase().includes(word));

type Props = {
  id?: string;
  label: string;
  /** One value, or several with `many`. */
  value: string[];
  choices: Choice[];
  onChange: (value: string[]) => void;
  many?: boolean;
  placeholder: string;
  empty?: string;
  invalid?: boolean;
  className?: string;
};

/** A list to choose from that can be searched, for when there may be hundreds. */
export function Picker({ id, label, value, choices, onChange, many, placeholder, empty = "Nothing matches.", invalid, className }: Props) {
  const list = useId();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [at, setAt] = useState(0);
  const box = useRef<HTMLUListElement>(null);
  const shown = useMemo(() => (typed.trim() ? choices.filter((c) => finds(c, typed.trim())) : choices).slice(0, 80), [choices, typed]);
  const chosen = choices.filter((c) => value.includes(c.value));

  const choose = (c: Choice) => {
    if (!many) {
      onChange([c.value]);
      setOpen(false);
    } else onChange(value.includes(c.value) ? value.filter((v) => v !== c.value) : [...value, c.value]);
  };
  const move = (to: number) => {
    const next = Math.max(0, Math.min(shown.length - 1, to));
    setAt(next);
    box.current?.children[next]?.scrollIntoView({ block: "nearest" });
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown") move(at + 1);
    else if (e.key === "ArrowUp") move(at - 1);
    else if (e.key === "Home") move(0);
    else if (e.key === "End") move(shown.length - 1);
    else if (e.key === "Enter" && shown[at]) choose(shown[at]);
    else return;
    e.preventDefault();
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setTyped("");
        setAt(Math.max(0, choices.findIndex((c) => value.includes(c.value))));
      }}
    >
      <PopoverTrigger
        id={id}
        aria-label={`${label}: ${chosen.map((c) => c.label).join(", ") || placeholder}`}
        aria-invalid={invalid}
        className={cn("flex min-h-10 w-full items-center justify-between gap-2 rounded-md border border-input bg-field py-1.5 pr-2.5 pl-3 text-left outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive", className)}
      >
        <span className={cn("min-w-0 truncate", chosen.length === 0 && "text-muted-foreground")}>{chosen.map((c) => c.label).join(", ") || placeholder}</span>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--radix-popover-trigger-width) min-w-64 gap-0 overflow-hidden p-0">
        {choices.length > 7 && (
          <input
            autoFocus
            role="combobox"
            aria-expanded
            aria-controls={list}
            aria-activedescendant={shown[at] ? `${list}-${at}` : undefined}
            aria-label={`Search: ${label}`}
            value={typed}
            onChange={(e) => {
              setTyped(e.target.value);
              setAt(0);
            }}
            onKeyDown={onKey}
            placeholder="Search"
            className="h-10 w-full border-b bg-transparent px-3 text-base outline-none"
          />
        )}
        <ul
          ref={box}
          id={list}
          role="listbox"
          aria-label={label}
          aria-multiselectable={many}
          aria-activedescendant={choices.length > 7 ? undefined : shown[at] && `${list}-${at}`}
          tabIndex={choices.length > 7 ? -1 : 0}
          autoFocus={choices.length <= 7}
          onKeyDown={choices.length > 7 ? undefined : onKey}
          className="max-h-64 overflow-y-auto overscroll-contain p-1 outline-none"
        >
          {shown.map((c, i) => (
            <li
              key={c.value}
              id={`${list}-${i}`}
              role="option"
              aria-selected={value.includes(c.value)}
              onPointerMove={() => setAt(i)}
              onClick={() => choose(c)}
              className={cn("flex cursor-pointer items-center gap-2.5 rounded-sm px-2 py-1.5 text-[0.9375rem]", i === at && "bg-accent")}
            >
              {c.mark}
              <span className="min-w-0 flex-1">
                <span className="block truncate">{c.label}</span>
                {c.note && <span className="block truncate text-sm text-muted-foreground">{c.note}</span>}
              </span>
              {value.includes(c.value) && <Check className="size-4 shrink-0" aria-hidden />}
            </li>
          ))}
          {shown.length === 0 && <li className="px-2 py-3 text-muted-foreground">{empty}</li>}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
