"use client";
import { Check, CloudOff, History } from "lucide-react";
import type { Draft } from "../use-draft";
import { Button } from "../ui/button";

/** The few words under a writing box that say the writing is safe. */
export function DraftNote<T extends object>({ draft: { state } }: { draft: Draft<T> }) {
  if (state === "idle") return null;
  const { icon, words, about } = {
    saving: { icon: null, words: "Saving", about: undefined },
    account: { icon: <Check className="size-4 text-good" aria-hidden />, words: "Saved", about: "Saved to your account, so it is on your other devices too" },
    device: { icon: <CloudOff className="size-4" aria-hidden />, words: "Saved on this device", about: "It goes to your account as soon as there is a connection" },
  }[state];
  return (
    <span className="inline-flex items-center gap-1" title={about} data-testid="draft-state">
      {icon}
      {words}
    </span>
  );
}

/** Shown when the same writing was changed on two devices, or somebody started over. Neither version is thrown away. */
export function OtherVersion<T extends object>({ draft: { other, keeper } }: { draft: Draft<T> }) {
  if (!other) return null;
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-md border border-gold/60 bg-gold/10 px-4 py-2.5" role="status" data-testid="other-version">
      <p className="min-w-0 flex-1 basis-56">You have another version of this, from before or from a different device.</p>
      <Button type="button" variant="outline" size="sm" onClick={() => keeper.swap()}>
        <History /> Swap to it
      </Button>
    </div>
  );
}
