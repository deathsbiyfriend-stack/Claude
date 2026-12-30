"use client";
import { useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { coinsForPost, writtenLength, WRITING_PAY } from "@/lib/writing-coins";
import { PostBox, useSpoken } from "../cards/post-box";
import { pasteStyled } from "../paste";
import { Story } from "../story";
import { Textarea } from "../ui/textarea";
import type { Draft } from "../use-draft";
import { DraftNote, OtherVersion } from "./draft-note";
import { WritingTools } from "./writing-tools";

type Props = {
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder?: string;
  rows?: number;
  error?: string;
  /** Shows what the writing is worth so far. */
  earns?: boolean;
  /** Says whether the writing is saved, for forms that keep a draft. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- only its state is read, never what is in it
  draft?: Draft<any>;
  /** The character who is speaking. The box looks like their posts do. */
  as?: string | null;
};

/** A box to write in, with formatting buttons and a preview that matches how it will look. */
export function WritingBox({ value, onChange, label, placeholder, rows = 8, error, earns, draft, as }: Props) {
  const worn = useSpoken(as);
  const id = useId();
  const box = useRef<HTMLTextAreaElement>(null);
  const [preview, setPreview] = useState(false);
  const tab = "h-9 border-b-[3px] px-3 text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/60";
  const shown = <div style={{ minHeight: `${rows * 1.72}rem` }}>{value.trim() ? <Story>{value}</Story> : <p className="text-muted-foreground">Nothing to preview yet.</p>}</div>;
  const field = (className: string) => (
    <Textarea ref={box} id={id} value={value} onChange={(e) => onChange(e.target.value)} onPaste={pasteStyled} rows={rows} placeholder={placeholder} aria-invalid={Boolean(error)} aria-describedby={`${id}-note`} className={cn("pb-write !field-sizing-fixed resize-y px-4 py-3", className)} />
  );
  return (
    <div>
      {draft && <OtherVersion draft={draft} />}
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
      {!preview && <WritingTools box={box} value={value} onChange={onChange} apart={worn !== null} />}
      {worn ? (
        <PostBox view={worn} className={cn("mt-2", preview && "p-4 sm:p-5")}>
          {preview ? shown : field("block rounded-[inherit]")}
        </PostBox>
      ) : preview ? (
        <div className="rounded-md border border-input bg-field px-4 py-3">{shown}</div>
      ) : (
        field("rounded-t-none")
      )}
      <div className="mt-1.5 flex flex-wrap justify-between gap-x-6 gap-y-1 text-sm text-muted-foreground">
        <p id={`${id}-note`} className={cn(error && "font-semibold text-destructive")}>
          {error ?? "Select some words, then press a button to style them. @username lets a player know."}
        </p>
        {(earns || draft) && (
          <div className="flex flex-wrap gap-x-4">
            {draft && <DraftNote draft={draft} />}
            {earns && <Worth text={value} />}
          </div>
        )}
      </div>
    </div>
  );
}

/** The count a writer watches go up. Paid as soon as it is posted. */
function Worth({ text }: { text: string }) {
  const length = writtenLength(text);
  const coins = text.trim() ? coinsForPost(length) : 0;
  return (
    <p className="num" title={`${WRITING_PAY.post} coins for a post and ${WRITING_PAY.coins} for every ${WRITING_PAY.every} characters, up to ${WRITING_PAY.longest.toLocaleString("en-US")}, as soon as you post it`} data-testid="worth">
      {length.toLocaleString("en-US")} characters, <span className={cn(coins > 0 && "font-bold text-foreground")}>{coins.toLocaleString("en-US")} coins</span>
      {length >= WRITING_PAY.longest && ", the most one post can earn"}
    </p>
  );
}
