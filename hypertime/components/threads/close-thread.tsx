"use client";
import { Lock, LockOpen } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { api, useRequest } from "@/lib/client";
import { CLOSING_LIMIT, ENDING, ENDINGS, REOPEN_HOURS, type Ending } from "@/lib/threads/turns";
import { Field, FormError } from "../field";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "../ui/dialog";
import { Textarea } from "../ui/textarea";
import { EndPanel } from "./end-panel";

type Props = { thread: { id: string; title: string }; /** They started it, so this is the end of their story. Otherwise a moderator is stepping in. */ own: boolean; /** Moderators can open it again at any time. */ staff: boolean; /** Written in character, so it can have an ending. */ story?: boolean; /** The button that opens it. */ children?: ReactNode; open?: boolean; onOpenChange?: (open: boolean) => void };

/** Asks how a story ends before it locks the thread. */
export function CloseThread({ thread, own, staff, story = true, children, ...outside }: Props) {
  const router = useRouter();
  const [inside, setInside] = useState(false);
  const [open, setOpen] = [outside.open ?? inside, outside.onOpenChange ?? setInside];
  const [ending, setEnding] = useState<Ending | null>(null);
  const [closing, setClosing] = useState("");
  const { run, pending, error, fields } = useRequest();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {children && <DialogTrigger asChild>{children}</DialogTrigger>}
      <DialogContent className="sm:max-w-lg">
        <DialogTitle className="pr-8 text-2xl">Lock this thread?</DialogTitle>
        <DialogDescription>
          Nobody can post in “{thread.title}” any more, and everybody in it is told{own ? "" : " that a moderator locked it"}. {staff ? "You can open it again whenever you want." : `You can open it again within ${REOPEN_HOURS} hours. After that, ask a moderator.`}
        </DialogDescription>
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await api(`/api/threads/${thread.id}/lock`, { json: { ending, closing } });
              setOpen(false);
              toast.success("The thread is locked", { description: "Everybody in it has been told." });
              router.refresh();
            });
          }}
        >
          {story && (
            <fieldset>
              <legend className="mb-2 font-bold">How does it end?</legend>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {[null, ...ENDINGS].map((e) => (
                  <label key={e ?? "none"} className="cursor-pointer rounded-md border-2 border-input px-3.5 py-2.5 font-bold hover:bg-accent has-checked:border-gold has-checked:bg-accent has-focus-visible:ring-3 has-focus-visible:ring-ring/60">
                    <input type="radio" name="ending" className="sr-only" checked={ending === e} onChange={() => setEnding(e)} />
                    {e ? ENDING[e].words : "Just lock it"}
                  </label>
                ))}
              </div>
              {ending && <p className="mt-2 text-sm text-muted-foreground">{ENDING[ending].hint}</p>}
            </fieldset>
          )}
          <Field id="closing" label={own ? "Last words (optional)" : "A note for everybody (optional)"} error={fields.closing} hint={`Shown at the bottom of the thread. Up to ${CLOSING_LIMIT} characters.`}>
            <Textarea id="closing" value={closing} onChange={(e) => setClosing(e.target.value)} maxLength={CLOSING_LIMIT} rows={2} placeholder={own && story ? "The sun came up, and for once nobody was bleeding." : ""} aria-describedby="closing-note" />
          </Field>
          {(ending || closing.trim()) && (
            <div className="rounded-md ring-1 ring-border" data-testid="ending-preview">
              <EndPanel small ending={ending} closing={closing.trim()}>
                {!closing.trim() && <p className="text-sm text-muted-foreground">This is how your thread closes.</p>}
              </EndPanel>
            </div>
          )}
          <FormError>{error}</FormError>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={pending}>
              <Lock /> {pending ? "Locking" : "Lock the thread"}
            </Button>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Keep it open
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ReopenThread({ threadId, variant = "outline" }: { threadId: string; variant?: "outline" | "default" }) {
  const router = useRouter();
  const { run, pending, error } = useRequest();
  return (
    <>
      <Button
        variant={variant}
        disabled={pending}
        onClick={() =>
          run(async () => {
            await api(`/api/threads/${threadId}/unlock`, { method: "POST" });
            toast.success("The thread is open again");
            router.refresh();
          })
        }
      >
        <LockOpen /> {pending ? "Opening" : "Unlock"}
      </Button>
      {error && <FormError>{error}</FormError>}
    </>
  );
}
