"use client";
import { Ellipsis } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { whyNotBan } from "@/lib/ban-rules";
import { api, errorMessage } from "@/lib/client";
import { BanDialog } from "../moderation/ban-tools";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../ui/dropdown-menu";
import { Input } from "../ui/input";
import { useViewer } from "../viewer-context";

type Player = { id: string; username: string; role: "USER" | "MODERATOR" | "ADMIN"; banned: boolean; unconfirmed: boolean };

export function PlayerMenu({ player }: { player: Player }) {
  const viewer = useViewer();
  const router = useRouter();
  const [banning, setBanning] = useState(false);
  const [link, setLink] = useState<{ url: string; hours: number } | null>(null);
  if (!viewer || player.id === viewer.id || player.role === "ADMIN") return null;

  const act = (work: () => Promise<void>) => void work().catch((e) => toast.error(errorMessage(e)));
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={`More for ${player.username}`}>
            <Ellipsis />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuItem
            onSelect={() =>
              act(async () => {
                const { path, hours } = await api<{ path: string; hours: number }>(`/api/admin/users/${player.id}/reset-link`, { method: "POST" });
                setLink({ url: window.location.origin + path, hours });
              })
            }
          >
            Make a password reset link
          </DropdownMenuItem>
          {player.unconfirmed && (
            <DropdownMenuItem
              onSelect={() =>
                act(async () => {
                  await api(`/api/admin/users/${player.id}`, { method: "PATCH", json: { confirmEmail: true } });
                  toast.success(`${player.username} can post now`);
                  router.refresh();
                })
              }
            >
              Mark email as confirmed
            </DropdownMenuItem>
          )}
          {player.banned ? (
            <DropdownMenuItem
              onSelect={() =>
                act(async () => {
                  await api(`/api/moderation/bans/${player.id}`, { method: "DELETE" });
                  toast.success(`${player.username} can sign in again`);
                  router.refresh();
                })
              }
            >
              Lift the ban
            </DropdownMenuItem>
          ) : (
            !whyNotBan(viewer, player) && <DropdownMenuItem onSelect={() => setBanning(true)}>Ban</DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <BanDialog player={player} open={banning} onOpenChange={setBanning} />
      <Dialog open={link !== null} onOpenChange={(open) => !open && setLink(null)}>
        <DialogContent>
          <DialogTitle className="pr-8 text-2xl [overflow-wrap:anywhere]">Reset link for {player.username}</DialogTitle>
          <DialogDescription>Send this to them privately. It works once, for {link?.hours} hours, and anyone who has it can take over the account.</DialogDescription>
          <Input readOnly aria-label="Reset link" value={link?.url ?? ""} onFocus={(e) => e.target.select()} />
          <div className="flex gap-2">
            <Button
              onClick={() =>
                navigator.clipboard.writeText(link!.url).then(
                  () => toast.success("Link copied"),
                  () => toast.error("Your browser blocked copying. Select the link and copy it yourself."),
                )
              }
            >
              Copy the link
            </Button>
            <Button variant="outline" onClick={() => setLink(null)}>
              Done
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
