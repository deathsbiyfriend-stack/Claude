"use client";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { api, errorMessage, useRequest } from "@/lib/client";
import { Button } from "../ui/button";

export function BannerButton({ itemId, name, equipped, kind = "Banner" }: { itemId: string; name: string; equipped: boolean; kind?: "Banner" | "Scene" }) {
  const router = useRouter();
  const { run, pending } = useRequest();
  return (
    <Button
      variant={equipped ? "outline" : "default"}
      disabled={pending}
      aria-label={equipped ? `Take down ${name}` : `Put ${name} on your profile`}
      onClick={() =>
        run(async () => {
          await api("/api/shop/banner", { json: { itemId, equipped: !equipped } }).catch((e) => {
            toast.error(errorMessage(e));
            throw e;
          });
          toast.success(equipped ? `${kind} taken down` : `${name} is on your profile`);
          router.refresh();
        })
      }
    >
      {equipped ? "Take down" : "Put on profile"}
    </Button>
  );
}
