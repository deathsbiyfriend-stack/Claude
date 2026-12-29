"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { UserAvatar } from "@/components/avatar";
import { Field, FormError } from "@/components/field";
import Link from "@/components/link";
import { TimeAgo } from "@/components/time-ago";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { api, useRequest } from "@/lib/client";
import type { LetterView } from "@/lib/comics/letters-page";
import { Ask } from "./ask";

export const TakeBack = ({ id }: { id: string }) => (
  <Ask trigger={<Button variant="outline" size="sm">Take it back</Button>} title="Take this letter back?" verb="Take it back" danger no="Leave it" act={() => api(`/api/comics/letters/${id}`, { method: "DELETE" })} done="The letter is gone.">
    It is gone for good, and it leaves the letters page if it was printed.
  </Ask>
);

/** One letter on the desk of whoever makes the comic. */
export function LetterCard({ letter: l }: { letter: LetterView }) {
  const router = useRouter();
  const { run, pending, error, fields } = useRequest();
  const [answer, setAnswer] = useState(l.response ?? "");
  const go = (work: () => Promise<unknown>, said: string) =>
    void run(async () => {
      await work();
      toast.success(said);
      router.refresh();
    });
  const changed = answer.trim() !== (l.response ?? "");
  const at = `/api/comics/letters/${l.id}`;
  return (
    <li className="rounded-md bg-card p-5" data-testid="letter-card">
      <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-muted-foreground">
        <UserAvatar user={l.author} size={32} />
        <Link href={`/u/${l.author.username}`} className="text-base font-bold text-foreground hover:underline">
          {l.author.username}
        </Link>
        <TimeAgo date={l.createdAt} />
        {l.issue && <span>about #{l.issue.issueNumber}</span>}
        {l.reportedAt && <span className="font-bold text-destructive">Reported. A moderator reads it first.</span>}
      </p>
      {l.subject && <h3 className="mt-3 text-xl [overflow-wrap:anywhere]">{l.subject}</h3>}
      <p className="mt-2 font-(family-name:--font-prose) leading-relaxed whitespace-pre-line [overflow-wrap:anywhere]">{l.body}</p>
      <Field id={`answer-${l.id}`} label="Your answer" hint="Optional. It is printed under the letter." error={fields.response} className="mt-4">
        <Textarea id={`answer-${l.id}`} value={answer} maxLength={2000} rows={3} onChange={(e) => setAnswer(e.target.value)} />
      </Field>
      <div className="mt-3 flex flex-wrap gap-2">
        {l.status !== "PUBLISHED" && (
          <Button variant="gold" disabled={pending || !!l.reportedAt} onClick={() => go(() => api(`${at}/publish`, { json: { response: answer } }), "It is on the letters page.")}>
            Print it
          </Button>
        )}
        {changed && (
          <Button variant="outline" disabled={pending} onClick={() => go(() => api(at, { method: "PATCH", json: { response: answer } }), answer.trim() ? "They will read your answer." : "Your answer is gone.")}>
            {l.status === "PUBLISHED" ? "Save the answer" : "Answer without printing"}
          </Button>
        )}
        {l.status !== "DECLINED" && (
          <Button variant="outline" disabled={pending} onClick={() => go(() => api(`${at}/decline`, { method: "POST" }), l.status === "PUBLISHED" ? "It is off the page." : "It will not be printed.")}>
            {l.status === "PUBLISHED" ? "Take it off the page" : "Do not print"}
          </Button>
        )}
        {!l.reportedAt && (
          <Ask trigger={<Button variant="ghost">Report</Button>} title="Report this letter?" field={{ label: "What is wrong with it?", needed: true }} verb="Report it" act={(note) => api(`${at}/report`, { json: { note } })} done="A moderator will look at it.">
            A moderator reads it, and takes it away if it breaks the rules.
          </Ask>
        )}
      </div>
      <div className="mt-3 empty:hidden">
        <FormError>{Object.keys(fields).length === 0 && error}</FormError>
      </div>
    </li>
  );
}
