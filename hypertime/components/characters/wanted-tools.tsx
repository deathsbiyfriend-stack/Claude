"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { api, errorMessage, useRequest } from "@/lib/client";
import { Field, FormError } from "../field";
import { Button } from "../ui/button";
import { Input } from "../ui/input";

export function WantedForm({ left }: { left: number }) {
  const router = useRouter();
  const { run, pending, error, fields } = useRequest();
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      await api("/api/wanted", { json: { name, note } });
      toast.success(`${name.trim()} is on the list`, { description: "You will be told when somebody plays them." });
      setName("");
      setNote("");
      router.refresh();
    });
  };
  return (
    <form onSubmit={submit} className="space-y-4 rounded-md bg-card p-5" noValidate>
      <Field id="wanted-name" label="Who do you want to see?" error={fields.name}>
        <Input id="wanted-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Raven" aria-invalid={Boolean(fields.name)} />
      </Field>
      <Field id="wanted-note" label="Why (optional)" error={fields.note} hint="What you would like to write with them. Everyone can read this.">
        <Input id="wanted-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="My Beast Boy misses her" aria-describedby="wanted-note-note" />
      </Field>
      {!fields.name && !fields.note && <FormError>{error}</FormError>}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button type="submit" variant="gold" disabled={pending || !name.trim()}>
          {pending ? "Adding" : "Add to the list"}
        </Button>
        <span className="text-sm text-muted-foreground">{left > 0 ? `Room for ${left} more` : "Take one off to add another"}</span>
      </div>
    </form>
  );
}

export function RemoveWanted({ id, name, own }: { id: string; name: string; own: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const remove = async () => {
    setPending(true);
    try {
      await api(`/api/wanted/${id}`, { method: "DELETE" });
      toast.success(`${name} is off the list`);
      router.refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setPending(false);
    }
  };
  return (
    <button type="button" onClick={remove} disabled={pending} className="inline-link text-sm disabled:opacity-50">
      {own ? "Take off" : "Remove"}
      <span className="sr-only"> {name}</span>
    </button>
  );
}
