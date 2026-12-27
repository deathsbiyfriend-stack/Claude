"use client";
import { Bold, Heading, ImagePlus, Italic, Link2, Palette, Quote, Strikethrough, Underline, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ComponentProps, type CSSProperties, type RefObject } from "react";
import { api, useRequest } from "@/lib/client";
import { PALETTE } from "@/lib/ink";
import { MAX_COLORS } from "@/lib/settings";
import { cn } from "@/lib/utils";
import { align, applyEdit, block, dress, prefix, wrap, type Edit } from "@/lib/writing";
import { IMAGE_TYPES, uploadImage } from "../image-upload";
import { Button } from "../ui/button";
import { useViewer } from "../viewer-context";
import { AlignTool, FontTool, Menu, SizeTool, toolStyle, useChoose } from "./writing-menus";

const swatch = "size-9 rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/60";
const inkStyle = (color: string) => ({ "--ink": color, background: "currentColor" }) as CSSProperties;

function Tool({ label, className, ...props }: { label: string } & ComponentProps<"button">) {
  // Pressing a button would otherwise take the cursor out of the text, and the selection with it.
  return <button type="button" title={label} aria-label={label} onMouseDown={(e) => e.preventDefault()} className={cn(toolStyle, className)} {...props} />;
}

/** The row of buttons over a writing box: bold, italics, colour, pictures and the rest. */
export function WritingTools({ box, value, onChange, apart }: { box: RefObject<HTMLTextAreaElement | null>; value: string; onChange: (value: string) => void; /** The box below has a look of its own, so this is not joined to it. */ apart?: boolean }) {
  const file = useRef<HTMLInputElement>(null);
  const latest = useRef(value);
  useEffect(() => {
    latest.current = value;
  }, [value]);
  const { run, pending, error } = useRequest();

  const edit = (make: (text: string, start: number, end: number) => Edit) => {
    const el = box.current;
    if (!el) return;
    const e = make(el.value, el.selectionStart, el.selectionEnd);
    el.focus();
    el.setSelectionRange(e.from, e.to);
    // Goes in the way typing does, so the phone's or browser's own undo can take it back out.
    if (!document.execCommand(e.insert ? "insertText" : "delete", false, e.insert)) onChange(applyEdit(el.value, e));
    requestAnimationFrame(() => el.setSelectionRange(...e.select));
  };
  const around = (open: string, close = open) => edit((text, start, end) => wrap(text, start, end, open, close));
  const wear = (kind: "color" | "size" | "font") => (value: string | null) => edit((text, start, end) => dress(text, start, end, kind, value));

  useEffect(() => {
    const el = box.current;
    const keys = (e: KeyboardEvent) => {
      const mark = (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && { b: ["**", "**"], i: ["*", "*"], u: ["[u]", "[/u]"] }[e.key.toLowerCase()];
      if (!mark) return;
      e.preventDefault();
      edit((text, start, end) => wrap(text, start, end, mark[0], mark[1]));
    };
    el?.addEventListener("keydown", keys);
    return () => el?.removeEventListener("keydown", keys);
  });

  return (
    <div>
      <div role="group" aria-label="Formatting" className={cn("flex flex-wrap items-center gap-0.5 border border-input bg-card p-1", apart ? "rounded-md" : "rounded-t-md border-b-0")}>
        <Tool label="Bold" onClick={() => around("**")}>
          <Bold />
        </Tool>
        <Tool label="Italics" onClick={() => around("*")}>
          <Italic />
        </Tool>
        <Tool label="Underline" onClick={() => around("[u]", "[/u]")}>
          <Underline />
        </Tool>
        <Tool label="Strike through" onClick={() => around("~~")}>
          <Strikethrough />
        </Tool>
        <ColorTool onPick={wear("color")} box={box} />
        <SizeTool onPick={wear("size")} box={box} />
        <FontTool onPick={wear("font")} box={box} />
        <AlignTool onPick={(side) => edit((text, start, end) => align(text, start, end, side))} box={box} />
        <Tool label="Heading" onClick={() => edit((text, start, end) => prefix(text, start, end, "## "))}>
          <Heading />
        </Tool>
        <Tool label="Quote" onClick={() => edit((text, start, end) => prefix(text, start, end, "> "))}>
          <Quote />
        </Tool>
        <Tool
          label="Link"
          onClick={() =>
            edit((text, start, end) => {
              const words = text.slice(start, end) || "words to show";
              const at = start + words.length + 3;
              return { from: start, to: end, insert: `[${words}](https://)`, select: [at, at + 8] };
            })
          }
        >
          <Link2 />
        </Tool>
        <Tool label="Add a picture" className="w-auto gap-2 px-2.5 font-semibold sm:w-auto" disabled={pending} onClick={() => file.current?.click()}>
          <ImagePlus /> {pending ? "Uploading" : "Picture"}
        </Tool>
        <input
          ref={file}
          type="file"
          accept={IMAGE_TYPES}
          className="sr-only"
          tabIndex={-1}
          aria-label="Add a picture"
          onChange={(e) => {
            const picked = e.target.files?.[0];
            e.target.value = "";
            if (!picked) return;
            void run(async () => {
              const { url, width, height } = await uploadImage(picked, "post");
              const picture = `![](${url}#${width}x${height})`;
              if (box.current) edit((text, _start, end) => block(text, end, picture));
              // They switched to the preview while it was uploading.
              else onChange(applyEdit(latest.current, block(latest.current, latest.current.length, picture)));
            });
          }}
        />
      </div>
      {error && (
        <p role="alert" className="border-x border-input bg-crimson/12 px-3 py-2 text-sm font-semibold">
          {error}
        </p>
      )}
    </div>
  );
}

function ColorTool({ onPick, box }: { onPick: (hex: string | null) => void; box: RefObject<HTMLTextAreaElement | null> }) {
  return (
    <Menu label="Text colour" icon={<Palette />} box={box} className="w-72 gap-4 p-4">
      <Colors onPick={onPick} />
    </Menu>
  );
}

/** Colours to use now, and ones to keep for later. Saved colours belong to the account, so they are there on every device. */
function Colors({ onPick }: { onPick: (hex: string | null) => void }) {
  const choose = useChoose();
  const pick = (hex: string | null) => choose(() => onPick(hex));
  const viewer = useViewer();
  const router = useRouter();
  const { run, pending, error } = useRequest();
  const [custom, setCustom] = useState("#3fa7f5");
  const [saved, setSaved] = useState(viewer?.settings.colors ?? []);

  const keep = (colors: string[]) =>
    run(async () => {
      await api("/api/users/settings", { method: "PATCH", json: { colors } });
      setSaved(colors);
      router.refresh();
    });

  return (
    <>
      <div>
        <div className="mb-2 flex items-center justify-between gap-3">
          <p className="font-bold">Text colour</p>
          <button type="button" className="text-sm text-muted-foreground underline underline-offset-3 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/60" onClick={() => pick(null)}>
            Back to normal
          </button>
        </div>
        <div className="grid grid-cols-5 gap-2">
          {PALETTE.map((c) => (
            <button key={c.hex} type="button" title={c.name} aria-label={c.name} className={cn(swatch, "ink w-full")} style={inkStyle(c.hex)} onClick={() => pick(c.hex)} />
          ))}
        </div>
      </div>
      {saved.length > 0 && (
        <div>
          <p className="mb-2 font-bold">Saved</p>
          <ul className="grid grid-cols-5 gap-2">
            {saved.map((hex) => (
              <li key={hex} className="relative">
                <button type="button" title={hex} aria-label={`Saved colour ${hex}`} className={cn(swatch, "ink w-full")} style={inkStyle(hex)} onClick={() => pick(hex)} />
                <button
                  type="button"
                  aria-label={`Forget ${hex}`}
                  disabled={pending}
                  onClick={() => keep(saved.filter((c) => c !== hex))}
                  className="absolute -top-2 -right-2 flex size-5.5 items-center justify-center rounded-full border bg-popover outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60"
                >
                  <X className="size-3" strokeWidth={3} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div>
        <p className="mb-2 font-bold">Any colour</p>
        <div className="flex items-center gap-2">
          <input type="color" value={custom} onChange={(e) => setCustom(e.target.value)} aria-label="Choose any colour" className="h-9 w-14 cursor-pointer rounded-md border border-input bg-field p-1" />
          <Button type="button" size="sm" onClick={() => pick(custom)}>
            Use it
          </Button>
          <Button type="button" size="sm" variant="outline" disabled={pending || saved.includes(custom) || saved.length >= MAX_COLORS} onClick={() => keep([custom, ...saved])}>
            {saved.includes(custom) ? "Saved" : "Save it"}
          </Button>
        </div>
        <p className={cn("mt-2 text-sm", error ? "font-semibold text-destructive" : "text-muted-foreground")}>
          {error ?? (saved.length >= MAX_COLORS ? `You have ${MAX_COLORS} saved. Remove one to save another.` : "Very dark or pale colours are adjusted so everyone can read them.")}
        </p>
      </div>
    </>
  );
}
