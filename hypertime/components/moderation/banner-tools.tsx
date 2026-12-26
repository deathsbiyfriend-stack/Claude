"use client";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { api, useRequest } from "@/lib/client";
import { FormError } from "../field";
import { Button } from "../ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "../ui/dialog";

/** Banner pictures go up without a review, so moderators need a way to take one down. */
export function TakeDownBanner({ player }: { player: { id: string; username: string } }) {
  const router = useRouter();
  const { run, pending, error } = useRequest();
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" className="mb-1">
          Remove banner
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle className="pr-8 text-2xl [overflow-wrap:anywhere]">Remove {player.username}&rsquo;s banner picture?</DialogTitle>
        <DialogDescription>They are told, and they can upload a different one.</DialogDescription>
        <FormError>{error}</FormError>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() =>
              run(async () => {
                await api(`/api/moderation/banner/${player.id}`, { method: "DELETE" });
                toast.success("Banner picture removed");
                router.refresh();
              })
            }
          >
            Remove banner
          </Button>
          <DialogClose asChild>
            <Button variant="outline">Keep</Button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
