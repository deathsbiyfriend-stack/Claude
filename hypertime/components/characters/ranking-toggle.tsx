"use client";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { api, errorMessage, useRequest } from "@/lib/client";
import { Button } from "../ui/button";

/** Admins: whether a character or an NPC stands in the ranking. Their sheet stays the same either way. */
export function RankingToggle({ character }: { character: { id: string; name: string; unranked: boolean } }) {
  const router = useRouter();
  const { run, pending } = useRequest();
  const { id, name, unranked } = character;
  return (
    <Button
      variant="outline"
      disabled={pending}
      onClick={() =>
        void run(async () => {
          try {
            await api(`/api/admin/characters/${id}/ranking`, { method: "PUT", json: { ranked: unranked } });
            toast.success(unranked ? `${name} is back in the ranking` : `${name} is out of the ranking, and keeps every stat`);
            router.refresh();
          } catch (e) {
            toast.error(errorMessage(e));
          }
        })
      }
    >
      {unranked ? "Put back in the ranking" : "Take out of the ranking"}
    </Button>
  );
}
