"use client";
import { ImagePlus, X } from "lucide-react";
import Image from "next/image";
import { useId, useRef, useState, type DragEvent, type ReactNode } from "react";
import { IMAGE_TYPES } from "@/components/image-upload";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, errorMessage } from "@/lib/client";
import type { PictureView } from "@/lib/comics/pictures";
import { cn } from "@/lib/utils";

type Use = "COVER" | "SPLASH" | "PIN_UP" | "AD" | "SOAPBOX" | "LOGO";
/** The picture field every part of a comic uses: choose one or drop it, and say what is on it. */
export function PictureField({ use, value, onChange, label, hint, className }: { use: Use; value: PictureView | null; onChange: (picture: PictureView | null) => void; label: string; hint?: ReactNode; className?: string }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [alt, setAlt] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const send = async (file: File | undefined) => {
    if (!file) return;
    if (!IMAGE_TYPES.split(",").includes(file.type)) return setProblem("Use a JPG, PNG, WebP, AVIF or GIF picture.");
    setBusy(true);
    setProblem(null);
    try {
      const form = new FormData();
      form.set("file", file);
      form.set("use", use);
      form.set("alt", alt.trim());
      onChange((await api<{ picture: PictureView }>("/api/comics/pictures", { form })).picture);
      setAlt("");
    } catch (e) {
      setProblem(errorMessage(e));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    void send(e.dataTransfer.files[0]);
  };
  return (
    <div className={cn("space-y-2", className)} role="group" aria-labelledby={`${id}-label`}>
      <p id={`${id}-label`} className="font-bold">
        {label}
      </p>
      <div onDragOver={(e) => (e.preventDefault(), setOver(true))} onDragLeave={() => setOver(false)} onDrop={drop} className={cn("flex items-center gap-4 rounded-md border-2 border-dashed border-input p-3", over && "border-gold bg-accent")}>
        {value ? (
          <Image src={value.src} alt={value.alt} width={value.width} height={value.height} sizes="120px" placeholder="blur" blurDataURL={value.blur} className="max-h-28 w-auto max-w-28 rounded-sm" />
        ) : (
          <span className="grid size-20 shrink-0 place-items-center rounded-sm bg-accent" aria-hidden>
            <ImagePlus className="size-7 text-muted-foreground" />
          </span>
        )}
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()}>
              {busy ? "Sending it..." : value ? "Choose another" : "Choose a picture"}
            </Button>
            {value && (
              <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)}>
                <X aria-hidden /> Take it off
              </Button>
            )}
          </div>
          <input ref={input} type="file" accept={IMAGE_TYPES} className="sr-only" tabIndex={-1} aria-label={label} data-use={use} onChange={(e) => void send(e.target.files?.[0])} />
          {value?.status === "PENDING" && <p className="text-sm font-semibold text-gold-ink">A moderator looks at it first. Until then only you see it.</p>}
          {value?.status === "DENIED" && <p className="text-sm font-semibold text-destructive">It was sent back{value.comment ? `: ${value.comment}` : ". Choose another one."}</p>}
          {!value && hint && <p className="text-sm text-muted-foreground">{hint}</p>}
        </div>
      </div>
      {!value && use !== "LOGO" && <Input value={alt} maxLength={200} onChange={(e) => setAlt(e.target.value)} aria-label="What is on the picture" placeholder="What is on it, for people who cannot see it (before you choose)" className="h-9" />}
      {problem && (
        <p role="alert" className="text-sm font-semibold text-destructive">
          {problem}
        </p>
      )}
    </div>
  );
}
