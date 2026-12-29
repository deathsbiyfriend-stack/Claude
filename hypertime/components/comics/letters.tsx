"use client";
import { Flag, Mail } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { UserAvatar } from "@/components/avatar";
import { Field, FormError, selectClass } from "@/components/field";
import Link from "@/components/link";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useViewer } from "@/components/viewer-context";
import { api, useRequest } from "@/lib/client";
import { COMICS, monthName } from "@/lib/comics/kinds";
import type { LetterView } from "@/lib/comics/letters-page";
import { isMod } from "@/lib/roles";
import { Ask } from "./ask";

type Issue = { id: string; issueNumber: number; title: string | null };

/** The letters page of a comic, as it is printed. */
export function LettersPage({ run, letters, issues, open, own }: { run: { id: string; title: string }; letters: LetterView[]; issues: Issue[]; /** Whether this comic takes letters now. */ open: boolean; own: boolean }) {
  const viewer = useViewer();
  const mod = isMod(viewer);
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-4xl">Letters</h2>
        {own ? (
          <Button asChild variant="outline">
            <Link href={`/comics/runs/${run.id}/letters`}>
              <Mail aria-hidden /> Your letter box
            </Link>
          </Button>
        ) : (
          open && <WriteLetter run={run} issues={issues} />
        )}
      </div>
      {letters.length === 0 ? (
        <p className="rounded-md bg-card p-5 text-muted-foreground">{open ? (own ? "Nothing printed yet. When a reader writes, you decide what goes on this page." : "Nothing printed yet. The first letter could be yours.") : "This comic does not take letters at the moment."}</p>
      ) : (
        <ol className="cx-mail" data-testid="letters">
          {letters.map((l) => (
            <li key={l.id} id={`letter-${l.id}`} className="scroll-mt-20">
              {l.won && <p className="cx-mail-prize">Letter of the Month, {monthName(l.won)}</p>}
              {l.subject && <h3>{l.subject}</h3>}
              <p className="whitespace-pre-line">{l.body}</p>
              <p className="cx-mail-from">
                <UserAvatar user={l.author} size={28} />
                <Link href={`/u/${l.author.username}`} className="font-bold hover:underline">
                  {l.author.username}
                </Link>
                {l.from && <span>{l.from}</span>}
                {l.issue && <span>About #{l.issue.issueNumber}</span>}
              </p>
              {l.response && (
                <blockquote>
                  <p className="whitespace-pre-line">{l.response}</p>
                </blockquote>
              )}
              {viewer && viewer.id !== l.author.id && (
                <div className="mt-2 flex gap-1">
                  {!l.reportedAt && (
                    <Ask
                      trigger={
                        <Button variant="ghost" size="xs" className="cx-mail-tool">
                          <Flag aria-hidden /> Report
                        </Button>
                      }
                      title="Report this letter?"
                      field={{ label: "What is wrong with it?", needed: true }}
                      verb="Report it"
                      act={(note) => api(`/api/comics/letters/${l.id}/report`, { json: { note } })}
                      done="A moderator will look at it."
                    >
                      A moderator reads it, and takes it down if it breaks the rules.
                    </Ask>
                  )}
                  {mod && (
                    <Ask
                      trigger={
                        <Button variant="ghost" size="xs" className="cx-mail-tool">
                          Remove
                        </Button>
                      }
                      title="Remove this letter?"
                      field={{ label: "Why (its writer sees this)" }}
                      verb="Remove it"
                      danger
                      act={(why) => api(`/api/comics/letters/${l.id}${why ? `?reason=${encodeURIComponent(why)}` : ""}`, { method: "DELETE" })}
                      done="The letter is gone."
                    >
                      It leaves the letters page for good.
                    </Ask>
                  )}
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function WriteLetter({ run: comic, issues }: { run: { id: string; title: string }; issues: Issue[] }) {
  const viewer = useViewer();
  const router = useRouter();
  const path = usePathname();
  const { run, pending, error, fields } = useRequest();
  const [open, setOpen] = useState(false);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [issueId, setIssue] = useState("");
  return (
    <Dialog open={open} onOpenChange={(to) => (viewer ? setOpen(to) : router.push(`/login?next=${encodeURIComponent(path)}`))}>
      <DialogTrigger asChild>
        <Button variant="gold">
          <Mail aria-hidden /> Write a letter
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl">
        <DialogTitle className="pr-8 text-2xl [overflow-wrap:anywhere]">A letter to {comic.title}</DialogTitle>
        <DialogDescription>Whoever makes the comic reads it, and can print it with an answer. The best letter of the month wins {COMICS.prize} coins.</DialogDescription>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await api(`/api/comics/runs/${comic.id}/letters`, { json: { subject, body, issueId: issueId || null } });
              setOpen(false);
              setSubject("");
              setBody("");
              toast.success("Your letter is in the post", { description: "You hear about it when they answer it or print it." });
            });
          }}
        >
          <Field id="letter-subject" label="Subject (optional)" error={fields.subject}>
            <Input id="letter-subject" value={subject} maxLength={100} onChange={(e) => setSubject(e.target.value)} />
          </Field>
          <Field id="letter-body" label="Your letter" hint={`${body.length} of ${COMICS.letter}`} error={fields.body}>
            <Textarea id="letter-body" value={body} maxLength={COMICS.letter} rows={7} onChange={(e) => setBody(e.target.value)} aria-describedby="letter-body-note" />
          </Field>
          {issues.length > 1 && (
            <Field id="letter-issue" label="About which issue?" error={fields.issueId}>
              <select id="letter-issue" value={issueId} onChange={(e) => setIssue(e.target.value)} className={selectClass}>
                <option value="">The whole comic</option>
                {issues.map((i) => (
                  <option key={i.id} value={i.id}>
                    #{i.issueNumber}
                    {i.title && ` ${i.title}`}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <FormError>{Object.keys(fields).length === 0 && error}</FormError>
          <Button type="submit" variant="gold" disabled={pending || body.trim().length < 10}>
            {pending ? "One moment" : "Send it"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
