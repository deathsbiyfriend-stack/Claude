"use client";
import { useRouter } from "next/navigation";
import { useId, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Field, FormError } from "@/components/field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useRequest } from "@/lib/client";

/** A button that asks first, with room for a few words when the other side needs them. */
export function Ask({ trigger, title, children, field, verb, danger, no = "Cancel", act, done, then }: { trigger: ReactNode; title: string; children: ReactNode; field?: { label: string; hint?: string; max?: number; needed?: boolean }; verb: string; danger?: boolean; no?: string; act: (words: string) => Promise<unknown>; done?: string; /** Where to go afterwards, when this page is gone. */ then?: string }) {
  const id = useId();
  const router = useRouter();
  const { run, pending, error, fields, setError } = useRequest();
  const [open, setOpen] = useState(false);
  const [words, setWords] = useState("");
  return (
    <Dialog open={open} onOpenChange={(to) => (setOpen(to), setError(null))}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogTitle className="pr-8 text-2xl [overflow-wrap:anywhere]">{title}</DialogTitle>
        <DialogDescription>{children}</DialogDescription>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await act(words.trim());
              setOpen(false);
              setWords("");
              if (done) toast.success(done);
              if (then) router.push(then);
              router.refresh();
            });
          }}
        >
          {field && (
            <Field id={id} label={field.label} hint={field.hint} error={Object.values(fields)[0]}>
              <Textarea id={id} value={words} onChange={(e) => setWords(e.target.value)} rows={3} maxLength={field.max ?? 500} className="min-h-20" aria-describedby={`${id}-note`} />
            </Field>
          )}
          <FormError>{Object.keys(fields).length === 0 && error}</FormError>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant={danger ? "destructive" : "default"} disabled={pending || (field?.needed && words.trim().length < 3)}>
              {pending ? "One moment" : verb}
            </Button>
            <DialogClose asChild>
              <Button type="button" variant="outline">{no}</Button>
            </DialogClose>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
