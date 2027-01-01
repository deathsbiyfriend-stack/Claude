"use client";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { api, errorMessage, useRequest } from "@/lib/client";

/** What somebody can do with their own character in a scene: step out, come back, and ask the others to go on. */
export function useSceneMoves() {
  const router = useRouter();
  const { run, pending } = useRequest();
  const doIt = (work: () => Promise<void>) =>
    run(async () => {
      try {
        await work();
      } catch (e) {
        toast.error(errorMessage(e));
      }
      router.refresh();
    });
  const step = (threadId: string, who: { characterId: string; name: string }, out: boolean): Promise<void> | void =>
    void doIt(async () => {
      await api(`/api/threads/${threadId}/step-out`, { json: { characterId: who.characterId, out } });
      if (out) toast.success(`${who.name} stepped out of the scene`, { description: "Nobody waits for them there now. Writing again brings them back.", action: { label: "Undo", onClick: () => void step(threadId, who, false) } });
      else toast.success(`${who.name} is back in the scene`);
    });
  const nudge = (threadId: string, characterId: string) =>
    void doIt(async () => {
      const { asked } = await api<{ asked: number }>(`/api/threads/${threadId}/nudge`, { json: { characterId } });
      toast.success(asked === 1 ? "They know that you are waiting" : `${asked} people know that you are waiting`);
    });
  return { pending, step, nudge };
}
