"use client";
import { useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { Story } from "../story";
import { Textarea } from "../ui/textarea";
import { WritingTools } from "./writing-tools";

/** A box to write in, with formatting buttons and a preview that matches how it will look. */
export function WritingBox({ value, onChange, label, placeholder, rows = 8, error }: { value: string; onChange: (value: string) => void; label: string; placeholder?: string; rows?: number; error?: string }) {
  const id = useId();
  const box = useRef<HTMLTextAreaElement>(null);
  const [preview, setPreview] = useState(false);
  const tab = "h-9 border-b-[3px] px-3 text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/60";
  return (
    <div>
      <div className="flex items-end justify-between gap-4">
        <label htmlFor={id} className="pb-1.5 font-bold">
          {label}
        </label>
        <div className="flex" role="group" aria-label="View">
          <button type="button" aria-pressed={!preview} onClick={() => setPreview(false)} className={cn(tab, preview ? "border-transparent text-muted-foreground" : "border-gold")}>
            Write
          </button>
          <button type="button" aria-pressed={preview} onClick={() => setPreview(true)} className={cn(tab, preview ? "border-gold" : "border-transparent text-muted-foreground")}>
            Preview
          </button>
        </div>
      </div>
      {preview ? (
        <div className="rounded-md border border-input bg-field px-4 py-3" style={{ minHeight: `${rows * 1.72 + 1.5}rem` }}>
          {value.trim() ? <Story>{value}</Story> : <p className="text-muted-foreground">Nothing to preview yet.</p>}
        </div>
      ) : (
        <>
          <WritingTools box={box} value={value} onChange={onChange} />
          <Textarea ref={box} id={id} value={value} onChange={(e) => onChange(e.target.value)} rows={rows} placeholder={placeholder} aria-invalid={Boolean(error)} aria-describedby={`${id}-note`} className="!field-sizing-fixed resize-y rounded-t-none px-4 py-3 font-prose !text-[1.0625rem] leading-relaxed" />
        </>
      )}
      <p id={`${id}-note`} className={cn("mt-1.5 text-sm", error ? "font-semibold text-destructive" : "text-muted-foreground")}>
        {error ?? "Select some words, then press a button to style them. @username lets a player know."}
      </p>
    </div>
  );
}
