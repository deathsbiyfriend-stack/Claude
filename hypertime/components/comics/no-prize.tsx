"use client";
import { Award } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Field, FormError, selectClass } from "@/components/field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { api, useRequest } from "@/lib/client";
import { COMICS } from "@/lib/comics/kinds";

/** Somebody spotted a mistake, and can say why it is not one. */
export function SpotMistake({ comic, issues }: { comic: { id: string; title: string }; issues: { id: string; issueNumber: number; title: string | null }[] }) {
  const { run, pending, error, fields } = useRequest();
  const [open, setOpen] = useState(false);
  const [issueId, setIssue] = useState("");
  const [description, setDescription] = useState("");
  const [explanation, setExplanation] = useState("");
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Award aria-hidden /> Spot a mistake
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl">
        <DialogTitle className="pr-8 text-2xl">Did something not add up?</DialogTitle>
        <DialogDescription>
          Find a real slip in the story, and a moderator awards you a No-Prize: an envelope with nothing in it, and all the honour in the world. You can send in {COMICS.noPrizesPerMonth} a month.
        </DialogDescription>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await api("/api/comics/no-prizes", { json: { runId: comic.id, issueId: issueId || null, description, explanation } });
              setOpen(false);
              setDescription("");
              setExplanation("");
              toast.success("Sent to the moderators", { description: "You will hear whether it earns a No-Prize." });
            });
          }}
        >
          {issues.length > 1 && (
            <Field id="slip-issue" label="Where is it?" error={fields.issueId}>
              <select id="slip-issue" value={issueId} onChange={(e) => setIssue(e.target.value)} className={selectClass}>
                <option value="">Somewhere in {comic.title}</option>
                {issues.map((i) => (
                  <option key={i.id} value={i.id}>
                    #{i.issueNumber}
                    {i.title && ` ${i.title}`}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field id="slip-what" label="What does not add up?" hint="At least 20 characters. Say where it is, so that they can find it." error={fields.description}>
            <Textarea id="slip-what" value={description} maxLength={1500} rows={4} onChange={(e) => setDescription(e.target.value)} aria-describedby="slip-what-note" />
          </Field>
          <Field id="slip-why" label="Why is it not a mistake at all? (optional)" hint="The classic way to earn one: explain it away." error={fields.explanation}>
            <Textarea id="slip-why" value={explanation} maxLength={1500} rows={3} onChange={(e) => setExplanation(e.target.value)} aria-describedby="slip-why-note" />
          </Field>
          <FormError>{Object.keys(fields).length === 0 && error}</FormError>
          <Button type="submit" variant="gold" disabled={pending || description.trim().length < 20}>
            {pending ? "One moment" : "Send it in"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
