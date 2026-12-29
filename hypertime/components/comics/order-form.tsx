"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Field, FormError } from "@/components/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api, useRequest } from "@/lib/client";
import { COMICS } from "@/lib/comics/kinds";
import { IssueListEditor, type Listed } from "./issue-list-editor";

/** Makes a reading order, or changes one. */
export function OrderForm({ order }: { order?: { id: string; title: string; description: string; issues: Listed[] } }) {
  const router = useRouter();
  const { run, pending, error, fields } = useRequest();
  const [title, setTitle] = useState(order?.title ?? "");
  const [description, setDescription] = useState(order?.description ?? "");
  const [issues, setIssues] = useState<Listed[]>(order?.issues ?? []);
  // If the list does not arrive the first time, the second try fills the order that is there already.
  const made = useRef(order?.id);
  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          if (made.current) await api(`/api/comics/reading-orders/${made.current}`, { method: "PATCH", json: { title, description } });
          else made.current = (await api<{ id: string }>("/api/comics/reading-orders", { json: { title, description } })).id;
          const id = made.current;
          await api(`/api/comics/reading-orders/${id}/entries`, { method: "PATCH", json: { entries: issues.map((i) => ({ issueId: i.id, note: i.note })) } });
          toast.success(order ? "Saved" : "Your reading order is up");
          router.push(`/comics/reading-orders/${id}`);
          router.refresh();
        });
      }}
    >
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Field id="order-title" label="Title" error={fields.title}>
          <Input id="order-title" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field id="order-about" label="What is it for?" hint="Who should read this, and why in this order?" error={fields.description}>
          <Textarea id="order-about" value={description} maxLength={1000} rows={3} onChange={(e) => setDescription(e.target.value)} />
        </Field>
      </div>
      <IssueListEditor issues={issues} onChange={setIssues} notes most={COMICS.orderEntries} />
      <FormError>{(!fields.title && !fields.description && error) || (fields.entries ?? null)}</FormError>
      <Button type="submit" size="lg" variant="gold" disabled={pending || title.trim().length < 3 || description.trim().length < 10 || issues.length === 0}>
        {pending ? "One moment" : order ? "Save" : "Put it up"}
      </Button>
    </form>
  );
}
