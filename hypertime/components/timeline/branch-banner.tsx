"use client";
import { GitBranch } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { FormError } from "@/components/field";
import { Button } from "@/components/ui/button";
import { api, useRequest } from "@/lib/client";
import type { StreamBranch } from "@/lib/timeline/stream";

/** Says which branch is on the page, and where it left the main stream. Only there while branches are awake. */
export function BranchBanner({ branch, from, mayArchive, onLeave, onChanged }: { branch: StreamBranch; /** The title of the Flashpoint it began at. */ from: string | null; mayArchive: boolean; onLeave: () => void; onChanged: () => void }) {
  const [sure, setSure] = useState(false);
  const { pending, run, error } = useRequest();
  const archive = () =>
    run(async () => {
      await api(`/api/timeline/branches/${branch.id}/archive`, { method: "POST" });
      toast.success("The branch is archived. Everything in it is kept.");
      setSure(false);
      onChanged();
    });
  return (
    <section className="mb-10 rounded-md border-2 border-input bg-card px-5 py-4 text-card-foreground" data-testid="branch-banner" aria-label={`Branch: ${branch.name}`}>
      <p className="flex flex-wrap items-center gap-x-2.5 text-sm font-semibold text-muted-foreground">
        <GitBranch className="size-4.5" aria-hidden />
        {from ? `A branch, split off at “${from}”` : "A branch"}
        {branch.archived && <span className="rounded-sm bg-secondary px-1.5 py-px font-bold text-secondary-foreground">Archived</span>}
      </p>
      <h2 className="mt-1 text-3xl">{branch.name}</h2>
      <p className="mt-1.5 max-w-prose whitespace-pre-line">{branch.description}</p>
      <div className="mt-3.5 flex flex-wrap items-center gap-2">
        <Button variant="outline" onClick={onLeave}>
          Back to the main stream
        </Button>
        {mayArchive && !branch.archived && !sure && (
          <Button variant="ghost" onClick={() => setSure(true)}>
            Archive this branch
          </Button>
        )}
        {sure && (
          <>
            <span className="font-semibold">Nobody can add to it after that. It stays here to read.</span>
            <Button variant="destructive" disabled={pending} onClick={archive}>
              Archive it
            </Button>
            <Button variant="ghost" onClick={() => setSure(false)}>
              Keep it open
            </Button>
          </>
        )}
      </div>
      <FormError>{error}</FormError>
    </section>
  );
}
