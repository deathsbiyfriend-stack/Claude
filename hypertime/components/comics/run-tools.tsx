"use client";
import { Pencil, Trash2, Undo2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FormError } from "@/components/field";
import Link from "@/components/link";
import { Button } from "@/components/ui/button";
import { api, paidNote, useRequest } from "@/lib/client";
import { COMICS, isLive, RUN_STATUS, type RunStatus } from "@/lib/comics/kinds";
import { Ask } from "./ask";

type Run = { id: string; title: string; status: RunStatus; comment: string | null; issues: number; words: number; hidden: number };

/** Where a comic stands, for whoever makes it, and the buttons that move it along. */
export function OwnerBar({ run: r, waiting, admin }: { run: Run; /** Letters that nobody answered yet. */ waiting: number; /** Somebody else's comic, open to an admin. */ admin?: boolean }) {
  const router = useRouter();
  const { run, pending, error } = useRequest();
  const send = () =>
    void run(async () => {
      const { status } = await api<{ status: RunStatus }>(`/api/comics/runs/${r.id}/submit`, { method: "POST" });
      toast.success(status === "SUBMITTED" ? "The editors have it now" : `${r.title} is on the rack!`, { description: status === "SUBMITTED" ? "You will hear from them." : "It is canon, and everybody can read it." });
      router.refresh();
    });
  const back = () =>
    void run(async () => {
      await api(`/api/comics/runs/${r.id}/submit`, { method: "DELETE" });
      router.refresh();
    });
  const ready = r.issues > 0 && r.words > 0;
  return (
    <section className="mt-6 rounded-md border-l-[6px] border-gold bg-card p-4 sm:p-5" aria-label="Your comic" data-testid="owner-bar">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-64">
          <p className="text-lg font-bold">
            {admin ? "You see this bar as an admin. " : ""}
            {RUN_STATUS[r.status].name}
          </p>
          <p className="text-muted-foreground">{r.status === "DRAFT" && !ready ? "Add at least one issue, and you can send it to the editors." : r.status === "DRAFT" ? "Only you and the people credited can see it. Send it in when it is ready." : RUN_STATUS[r.status].about}</p>
          {r.hidden > 0 && (
            <p className="mt-1 font-semibold text-destructive">
              {r.hidden === 1 ? "One issue is" : `${r.hidden} issues are`} hidden, because {r.hidden === 1 ? "its thread was" : "their threads were"} sent back.
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {r.status === "DRAFT" && (
            <Button variant="gold" onClick={send} disabled={pending || !ready}>
              Send it to the editors
            </Button>
          )}
          {r.status === "SUBMITTED" && (
            <Button variant="outline" onClick={back} disabled={pending}>
              Take it back
            </Button>
          )}
          <Button asChild variant="outline">
            <Link href={`/comics/runs/${r.id}/edit`}>
              <Pencil aria-hidden /> Edit
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={`/comics/runs/${r.id}/interior`}>Interior Studio</Link>
          </Button>
          {isLive(r.status) && !admin && (
            <Button asChild variant="outline">
              <Link href={`/comics/runs/${r.id}/letters`}>Letter box{waiting > 0 && ` (${waiting})`}</Link>
            </Button>
          )}
          <DeleteRun run={r} />
        </div>
      </div>
      {r.comment && (
        <div className="mt-4 rounded-md border border-crimson bg-crimson/12 p-4">
          <p className="font-bold">The editors sent it back:</p>
          <p className="mt-1 whitespace-pre-line [overflow-wrap:anywhere]">{r.comment}</p>
        </div>
      )}
      <div className="mt-3 empty:hidden">
        <FormError>{error}</FormError>
      </div>
    </section>
  );
}

export const DeleteRun = ({ run: r, small }: { run: { id: string; title: string }; small?: boolean }) => (
  <Ask
    trigger={
      <Button variant="outline" size={small ? "icon" : "default"} aria-label={`Delete ${r.title}`}>
        <Trash2 aria-hidden /> {!small && "Delete"}
      </Button>
    }
    title={`Take ${r.title} off the rack?`}
    verb="Delete it"
    danger
    no="Keep it"
    act={() => api(`/api/comics/runs/${r.id}`, { method: "DELETE" })}
    done={`${r.title} is off the rack`}
    then="/me/shelf"
  >
    Nobody can read it any more. The threads it was made from stay where they are. You can bring it back for {COMICS.restoreDays} days, from your Long Box.
  </Ask>
);

export function RestoreRun({ run: r }: { run: { id: string; title: string } }) {
  const router = useRouter();
  const { run, pending } = useRequest();
  return (
    <Button
      variant="outline"
      disabled={pending}
      onClick={() =>
        void run(() => api(`/api/comics/runs/${r.id}/restore`, { method: "POST" })).then((ok) => {
          if (!ok) return void toast.error("It could not be brought back.");
          toast.success(`${r.title} is back`);
          router.refresh();
        })
      }
    >
      <Undo2 aria-hidden /> Bring it back
    </Button>
  );
}

/** What a moderator can do from the page itself. */
export function ModBar({ run: r, mine }: { run: { id: string; title: string; status: RunStatus }; mine: boolean }) {
  const router = useRouter();
  const { run, pending, error } = useRequest();
  if (r.status === "DRAFT") return null;
  const waiting = r.status === "SUBMITTED";
  return (
    <section className="mt-4 flex flex-wrap items-center gap-3 rounded-md border-2 border-dashed border-input p-4" aria-label="For moderators">
      <p className="mr-auto font-semibold">{waiting ? "This comic waits for a moderator." : "For moderators"}</p>
      {waiting && (
        <Button
          disabled={pending}
          onClick={() =>
            void run(async () => {
              const paid = await api<{ coins?: number }>(`/api/comics/runs/${r.id}/canonize`, { method: "POST" });
              toast.success(`${r.title} is canon`, paidNote(paid));
              router.refresh();
            })
          }
        >
          Make it canon
        </Button>
      )}
      {(!mine || waiting) && (
        <Ask
          trigger={<Button variant="outline">Send back</Button>}
          title={`Send ${r.title} back?`}
          field={{ label: "What has to change?", hint: "Whoever made it reads this.", needed: true, max: 1000 }}
          verb="Send it back"
          danger
          act={(comment) => api("/api/moderation/action", { json: { targetType: "COMIC_RUN", targetId: r.id, action: "DENY", comment } })}
          done="It is back with its owner."
        >
          It becomes a draft again, and leaves the rack until it is sent in once more.
        </Ask>
      )}
      <FormError>{error}</FormError>
    </section>
  );
}
