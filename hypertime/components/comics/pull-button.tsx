"use client";
import { BookmarkCheck, BookmarkPlus } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ComponentProps } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useViewer } from "@/components/viewer-context";
import { api, useRequest } from "@/lib/client";

/** Onto the pull list, or off it. */
export function PullButton({ runId, title, pulling: before, plain, ...props }: { runId: string; title: string; pulling: boolean; /** Dressed by the ad it is in. */ plain?: boolean } & Omit<ComponentProps<typeof Button>, "title">) {
  const viewer = useViewer();
  const router = useRouter();
  const path = usePathname();
  const [pulling, setPulling] = useState(before);
  const { run, pending } = useRequest();
  const press = async () => {
    if (!viewer) return router.push(`/login?next=${encodeURIComponent(path)}`);
    const done = await run(() => api<{ pulling: boolean }>("/api/comics/subscriptions", { json: { runId } }));
    if (!done) return void toast.error("That did not work. Try again in a moment.");
    setPulling(done.pulling);
    toast.success(done.pulling ? `${title} is on your pull list. You will hear about every new issue.` : `${title} is off your pull list.`);
    router.refresh();
  };
  const label = pulling ? "On your pull list" : "Add to your pull list";
  if (plain) {
    return (
      <button type="button" onClick={press} disabled={pending} aria-pressed={pulling}>
        {label}
      </button>
    );
  }
  return (
    <Button type="button" variant={pulling ? "secondary" : "outline"} {...props} onClick={press} disabled={pending} aria-pressed={pulling}>
      {pulling ? <BookmarkCheck aria-hidden /> : <BookmarkPlus aria-hidden />}
      {label}
    </Button>
  );
}
