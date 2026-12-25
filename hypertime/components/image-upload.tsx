"use client";
import { useId, useRef } from "react";
import { api, useRequest } from "@/lib/client";
import { Button } from "./ui/button";

/** Uploads straight away and hands back the stored address. The server resizes and re-encodes it. */
export function ImageUpload({ kind, value, onChange, label = "Upload an image" }: { kind: "portrait" | "avatar"; value: string | null; onChange: (url: string | null) => void; label?: string }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const { run, pending, error } = useRequest();
  return (
    <div className="space-y-2">
      <input
        ref={input}
        id={id}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
        className="sr-only"
        tabIndex={-1}
        aria-label={label}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          void run(async () => {
            const form = new FormData();
            form.set("file", file);
            form.set("kind", kind);
            onChange((await api<{ url: string }>("/api/uploads", { form })).url);
          });
        }}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" disabled={pending} onClick={() => input.current?.click()}>
          {pending ? "Uploading" : value ? "Replace the image" : label}
        </Button>
        {value && (
          <Button type="button" variant="ghost" onClick={() => onChange(null)}>
            Remove
          </Button>
        )}
      </div>
      {error ? (
        <p role="alert" className="text-sm font-semibold text-destructive">
          {error}
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">JPEG, PNG or WebP, up to 6 MB.</p>
      )}
    </div>
  );
}
