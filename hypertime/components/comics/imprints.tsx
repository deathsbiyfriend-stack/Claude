"use client";
import { Pencil, Trash2 } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Field, FormError } from "@/components/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, useRequest } from "@/lib/client";
import { COMICS } from "@/lib/comics/kinds";
import type { LongBox } from "@/lib/comics/read";
import { Ask } from "./ask";
import { PictureField } from "./picture-field";

type Imprint = LongBox["imprints"][number];

/** Small labels of somebody's own, under the Skepseis name. */
export function Imprints({ imprints }: { imprints: Imprint[] }) {
  const [open, setOpen] = useState<Imprint | "new" | null>(null);
  return (
    <div className="space-y-4">
      <p className="max-w-2xl text-muted-foreground">An imprint is a small label of your own, like a line for your horror comics. Its name and logo go on the covers and the credits page.</p>
      {imprints.length > 0 && (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {imprints.map((i) => (
            <li key={i.id} className="flex items-center gap-4 rounded-md bg-card p-4" data-testid="imprint">
              {i.logo ? <Image src={i.logo.src} alt="" width={i.logo.width} height={i.logo.height} sizes="56px" className="size-14 rounded-sm bg-white object-contain p-1" /> : <span className="grid size-14 place-items-center rounded-sm bg-gold text-2xl font-black text-(--on-gold)" aria-hidden>{i.name[0]}</span>}
              <div className="min-w-0 flex-1">
                <p className="text-lg leading-tight font-bold [overflow-wrap:anywhere]">{i.name}</p>
                <p className="text-sm text-muted-foreground">
                  {i.runs} {i.runs === 1 ? "comic" : "comics"}
                </p>
              </div>
              <Button variant="ghost" size="icon-sm" aria-label={`Change ${i.name}`} onClick={() => setOpen(i)}>
                <Pencil />
              </Button>
              <Ask
                trigger={
                  <Button variant="ghost" size="icon-sm" aria-label={`Delete ${i.name}`}>
                    <Trash2 />
                  </Button>
                }
                title={`Close ${i.name}?`}
                verb="Close it"
                danger
                no="Keep it"
                act={() => api(`/api/comics/sub-imprints/${i.id}`, { method: "DELETE" })}
                done={`${i.name} is closed.`}
              >
                Its comics stay, under the Skepseis name.
              </Ask>
            </li>
          ))}
        </ul>
      )}
      {open ? <ImprintForm key={open === "new" ? "new" : open.id} imprint={open === "new" ? null : open} onDone={() => setOpen(null)} /> : imprints.length < COMICS.imprints && <Button variant="outline" onClick={() => setOpen("new")}>Start an imprint</Button>}
    </div>
  );
}

function ImprintForm({ imprint, onDone }: { imprint: Imprint | null; onDone: () => void }) {
  const router = useRouter();
  const { run, pending, error, fields } = useRequest();
  const [name, setName] = useState(imprint?.name ?? "");
  const [logo, setLogo] = useState(imprint?.logo ?? null);
  return (
    <form
      className="max-w-xl space-y-4 rounded-md bg-card p-5"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          await api(imprint ? `/api/comics/sub-imprints/${imprint.id}` : "/api/comics/sub-imprints", { method: imprint ? "PATCH" : "POST", json: { name, logoId: logo?.id ?? null } });
          onDone();
          router.refresh();
        });
      }}
    >
      <Field id="imprint-name" label="Name" error={fields.name}>
        <Input id="imprint-name" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} autoFocus />
      </Field>
      <PictureField use="LOGO" label="Logo (optional)" hint="At least 100 by 60 pixels. Without one, the name is set in type." value={logo} onChange={setLogo} />
      <FormError>{Object.keys(fields).length === 0 && error}</FormError>
      <div className="flex gap-2">
        <Button type="submit" disabled={pending || name.trim().length < 2}>
          {pending ? "One moment" : imprint ? "Save" : "Start it"}
        </Button>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
