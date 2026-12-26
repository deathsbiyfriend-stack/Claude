"use client";
import { useId, useRef } from "react";
import { api, useRequest } from "@/lib/client";
import type { UploadKind } from "@/lib/uploads";
import { Button } from "./ui/button";

export const IMAGE_TYPES = "image/jpeg,image/png,image/webp,image/avif,image/gif";

export async function uploadImage(file: File, kind: UploadKind) {
  const form = new FormData();
  form.set("file", file);
  form.set("kind", kind);
  return api<{ url: string; width: number; height: number }>("/api/uploads", { form });
}

/** Uploads straight away and hands back the stored address. The server resizes and re-encodes it. */
export function ImageUpload({ kind, value, onChange, label = "Upload an image", required }: { kind: Exclude<UploadKind, "post">; value: string | null; onChange: (url: string | null) => void; label?: string; required?: boolean }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const { run, pending, error } = useRequest();
  return (
    <div className="space-y-2">
      <input
        ref={input}
        id={id}
        type="file"
        accept={IMAGE_TYPES}
        className="sr-only"
        tabIndex={-1}
        aria-label={label}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          void run(async () => onChange((await uploadImage(file, kind)).url));
        }}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" disabled={pending} onClick={() => input.current?.click()}>
          {pending ? "Uploading" : value ? "Replace the image" : label}
        </Button>
        {value && !required && (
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
