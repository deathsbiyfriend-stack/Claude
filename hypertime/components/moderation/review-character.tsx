"use client";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { api, paidNote, useRequest } from "@/lib/client";
import { FormError } from "../field";
import { ReviewForm } from "./review-form";

export function ReviewCharacter({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const { run, pending, error } = useRequest();
  return (
    <div className="space-y-3">
      <FormError>{error}</FormError>
      <ReviewForm
        pending={pending}
        onReview={(action, comment) =>
          run(async () => {
            const paid = await api<{ coins?: number }>("/api/moderation/action", { json: { targetType: "CHARACTER", targetId: id, action, comment: comment || undefined } });
            toast.success(action === "APPROVE" ? `${name} is approved` : `Sent back to ${name}'s player`, paidNote(paid));
            router.refresh();
          })
        }
      />
    </div>
  );
}
